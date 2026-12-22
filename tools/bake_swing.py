"""Reduce Bruce Hahne's CMU BVH conversions to torso, hip and hand tracks.
Run with the 64_01.bvh and 64_11.bvh paths, using numpy and scipy.
The model keeps its grip constraints, foot contacts and per-club impact poses.
"""
from pathlib import Path
import re
import sys
import json
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.ndimage import gaussian_filter1d


def joints(path):
    hierarchy, data = Path(path).read_text().split("MOTION")
    frames = np.array([line.split() for line in data.strip().splitlines()[3:]], float)
    stack, pose = [], {}
    col = 0
    for line in hierarchy.splitlines():
        tokens = line.split()
        if not tokens:
            continue
        if tokens[0] in ("JOINT", "ROOT", "End"):
            stack.append(tokens[-1])
        elif tokens[0] == "}":
            stack.pop()
        elif tokens[0] == "OFFSET":
            offset = np.array(tokens[1:], float)
        elif tokens[0] == "CHANNELS":
            if col == 0:
                pos = frames[:, :3]
                col = 3
            else:
                parent, mat = pose[stack[-2]]
                pos = parent + mat @ offset
            rot = Rotation.from_euler("ZYX", frames[:, col:col+3], degrees=True).as_matrix()
            pose[stack[-1]] = pos, rot if col == 3 else mat @ rot
            col += 3
    return {k: p * .056444 for k, (p, _) in pose.items()}


def tracks(path):
    j = joints(path)
    hip = j["LeftUpLeg"] - j["RightUpLeg"]
    shoulder = j["LeftArm"] - j["RightArm"]
    hands = (j["LeftHand"] + j["RightHand"]) / 2
    def yaw(v):
        return np.rad2deg(np.unwrap(np.arctan2(-v[:, 2], v[:, 0])))
    x = hip[:12].mean(axis=0)
    x[1] = 0
    x /= np.linalg.norm(x)
    return gaussian_filter1d(np.array([yaw(hip), yaw(shoulder), j["Hips"] @ x, j["Hips"][:, 1],
                                      hands @ x, hands[:, 1], j["RightFoot"][:, 1]]).T, 2, axis=0)


def bake(full, putt):
    # 120 Hz. Retimed takeaway, transition, impact and finish on the game's clock.
    def resample(path, time, source):
        data = tracks(path)
        at = np.interp(time, *zip(*source))
        curves = np.stack([np.interp(at, np.arange(len(data)), c) for c in data.T], axis=1)
        return np.round(curves - curves[0], 4)
    body = resample(full, np.arange(206) / 100, [
        (0, 137), (.30, 176), (.56, 210), (.86, 265), (.985, 305),
        (1.075, 318), (1.13, 329), (1.19, 340), (1.28, 352), (1.48, 374),
        (1.75, 409), (2.05, 446)])
    rock = resample(putt, np.arange(191) / 100, [
        (0, 282), (.55, 352), (.95, 393), (1.5, 463), (1.9, 496)])
    target = Path(__file__).resolve().parents[1] / 'js' / 'data' / 'swing.js'
    target.write_text("// CMU Graphics Lab 64_01 and 64_11. See tools/bake_swing.py.\nwindow.SwingCapture = " +
                      json.dumps(dict(full=body.tolist(), putt=rock[:, [0, 1, 2]].tolist()),
                                 separators=(',', ':')) + ";\n", encoding='utf-8')


if __name__ == '__main__':
    bake(*sys.argv[1:])
