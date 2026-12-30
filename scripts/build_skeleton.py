"""Builds public/skeleton.bin from BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0.

    python scripts/build_skeleton.py <isa_BP3D_4.0_obj_99.zip> <isa_element_parts.txt> public/skeleton.bin

Every bone is thinned to a triangle budget, and every vertex carries how much of each scored site it shows, so the page can
light the neck of the femur without lighting the knee. Needs numpy, trimesh and fast-simplification.
"""

import collections
import json
import struct
import sys
import zipfile

import fast_simplification
import numpy as np
import trimesh

SITES = ["spine", "hip", "shin", "wrist"]
KEEP = 0.16  # share of the triangles kept in a bone
FLOOR, CEILING = 180, 2600  # triangles in one bone, whatever its size
SKIN_TRIANGLES = 9000


def groups(path):
    parts, names = collections.defaultdict(set), {}
    for line in open(path, encoding="utf8").read().splitlines()[1:]:
        concept, name, element = line.split("\t")[:3]
        parts[name].add(element)
        names[concept] = name
    return parts


def read_obj(archive, path):
    v, f = [], []
    for line in archive.read(path).decode("ascii", "replace").splitlines():
        if line.startswith("v "):
            v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("f "):
            i = [int(x.split("/")[0]) - 1 for x in line.split()[1:]]
            f += [[i[0], i[k], i[k + 1]] for k in range(1, len(i) - 1)]
    mesh = trimesh.Trimesh(np.array(v), np.array(f), process=False)
    mesh.merge_vertices()  # the thickness of the X-ray needs closed surfaces
    return np.asarray(mesh.vertices, np.float32), np.asarray(mesh.faces, np.int64)


def thin(v, f, target):
    if len(f) <= target:
        return v, f
    v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    return v, f


def ramp(x, zero, one):
    return np.clip((x - zero) / (one - zero), 0, 1)


def main(zip_path, parts_path, out):
    archive = zipfile.ZipFile(zip_path)
    where = {n.rsplit("/", 1)[-1][:-4]: n for n in archive.namelist() if n.endswith(".obj")}
    parts = groups(parts_path)
    bones = set(parts["bone organ"])
    for extra in ("manubrium", "body of sternum", "xiphoid process", "sternum", "intervertebral disk"):
        if extra != "intervertebral disk":
            bones |= parts.get(extra, set())
    kind = {}
    for name in ("lumbar vertebra", "thoracic vertebra", "sacrum", "femur", "hip bone", "tibia", "fibula", "radius", "ulna", "carpal bone"):
        for e in parts[name]:
            kind[e] = name
    low_back = parts.get("tenth thoracic vertebra", set()) | parts.get("eleventh thoracic vertebra", set()) | parts.get("twelfth thoracic vertebra", set())

    vs, fs, ws, base = [], [], [], 0
    raw = 0
    for e in sorted(bones):
        if e not in where:
            print("missing", e)
            continue
        v, f = read_obj(archive, where[e])
        raw += len(f)
        k = kind.get(e)
        budget = np.clip(len(f) * KEEP, FLOOR, CEILING)
        v, f = thin(v, f, budget)
        w = np.zeros((len(v), 4), np.float32)
        height = v[:, 2]  # millimetres, up
        low, high = height.min(), height.max()
        along = (height - low) / max(high - low, 1e-6)
        if k == "lumbar vertebra":
            w[:, 0] = 1
        elif e in low_back:
            w[:, 0] = 0.45
        elif k == "sacrum":
            w[:, 0] = 0.5 * ramp(along, 0.4, 1)
        elif k == "femur":
            w[:, 1] = ramp(along, 0.5, 0.86)
        elif k == "hip bone":
            w[:, 1] = 0.55 * ramp(along, 0.85, 0.35)
        elif k in ("tibia", "fibula"):
            w[:, 2] = 1 if k == "tibia" else 0.6
        elif k in ("radius", "ulna"):
            w[:, 3] = ramp(along, 0.95, 0.35)
        elif k == "carpal bone":
            w[:, 3] = 0.7
        vs.append(v)
        fs.append(f + base)
        ws.append(w)
        base += len(v)
    bone_indices = sum(len(f) for f in fs) * 3

    (skin,) = parts["skin"]
    v, f = read_obj(archive, where[skin])
    v, f = thin(v, f, SKIN_TRIANGLES)
    vs.append(v)
    fs.append(f + base)
    ws.append(np.zeros((len(v), 4), np.float32))

    v, f, w = np.concatenate(vs), np.concatenate(fs), np.concatenate(ws)
    low, high = v.min(0), v.max(0)
    centre, half = (low + high) / 2, float((high - low).max() / 2)
    p = np.round((v - centre) / half * 32767).astype("<i2")
    wide = len(v) > 65535
    head = json.dumps(
        {
            "sites": SITES,
            "vertices": len(v),
            "indices": int(f.size),
            "boneIndices": int(bone_indices),
            "wide": wide,
            "halfHeightMm": round(half, 1),
            "source": "BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0",
        }
    ).encode()
    head += b" " * (-(len(head) + 4) % 4)
    with open(out, "wb") as o:
        o.write(struct.pack("<I", len(head)) + head)
        o.write(p.tobytes() + b"\0" * (-p.nbytes % 4))
        o.write(np.round(w * 255).astype("u1").tobytes())
        o.write(f.astype("<u4" if wide else "<u2").tobytes())
    print(f"{len(bones)} bones, {raw} triangles thinned to {bone_indices // 3}, skin {len(f) - bone_indices // 3}, {len(v)} vertices, wide={wide}")
    print("box (mm)", low.round(), high.round())


if __name__ == "__main__":
    main(*sys.argv[1:4])
