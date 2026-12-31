#!/usr/bin/env python3
"""Write examples/catalogue.json: the example list with titles and descriptions.

examples.json (kept by hand) says which examples exist and how they run; this adds a
readable title and the description from the comment at the top of each tcApp.cpp.
Run it after examples.json or the TrussC examples change:

    python3 _scripts/gen_examples_catalogue.py [path/to/TrussC]

The TrussC checkout defaults to ../TrussC next to this repository.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIVE = ROOT / "examples" / "examples.json"
SOURCE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT.parent / "TrussC"
ACRONYMS = {word.lower(): word for word in (
    "2D 3D FBO PBR FFT UI OSC TCP UDP HTTP HTTPS JSON XML GUI IME MIDI LUT HDR GPU VBO TLS API"
).split()}
ACRONYMS.update({"imgui": "ImGui", "gltf": "glTF"})
GROUP_NAMES = {
    "3d": "3D", "animation": "Animation", "communication": "Communication",
    "compute": "Compute", "events": "Events", "font": "Font", "graphics": "Graphics",
    "ImGui": "ImGui", "input_output": "Input / Output", "math": "Math",
    "network": "Network", "node": "Node", "shader": "Shader", "sound": "Sound",
    "templates": "Templates", "threads": "Threads", "utils": "Utilities",
    "video": "Video", "windowing": "Windowing",
}


def title_for(name):
    # Addon examples are named example-basic or exampleBasic: drop that prefix too
    name = re.sub(r"Example$", "", re.sub(r"^example(?:-|(?=[A-Z]))", "", name))
    name = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", name)
    name = re.sub(r"([a-z])([A-Z])", r"\1 \2", name)
    name = re.sub(r"([a-zA-Z])([23][dD])", r"\1 \2", name)
    name = re.sub(r"([23][dD])(?=[A-Z][a-z])", r"\1 ", name)
    return " ".join(ACRONYMS.get(w.lower(), w[:1].upper() + w[1:])
                    for w in re.split(r"[\s_-]+", name) if w)


def header_for(path):
    if not path.is_file():
        return "", ""
    header = []
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        if not line.strip():
            continue
        match = re.match(r"\s*//\s?(.*)", line)
        if not match:
            break
        text = match[1].strip()
        if text and not re.fullmatch(r"[=*_\-]+", text):
            header.append(text)
    if not header:
        return "", ""
    # Older addons use a different example name or tcApp.cpp in the heading.
    heading = re.sub(r"^\S+\s+[-–—]\s+", "", header[0])
    body = header[1:]
    name = path.parents[1].name
    if heading == "tcApp.cpp" or re.fullmatch(re.escape(name) + r"(?:\s+\(.*\))?", heading):
        if not body:
            return "", ""
        heading, *body = body
        # Some older headers wrap the opening sentence across comment lines.
        while body and not re.search(r"[.!?:]$", heading):
            heading += " " + body.pop(0)
    sentence = re.match(r".*?[.!?](?=\s|$)", heading)
    description = sentence[0] if sentence else heading
    remainder = heading[len(description):].strip()
    controls = " ".join(part for part in [remainder, *body] if part)
    return description, controls


def main():
    if not (SOURCE / "examples").is_dir():
        sys.exit(f"No TrussC checkout at {SOURCE}")
    data = json.loads(LIVE.read_text())
    result = {"groups": [], "examples": []}
    missing = []
    for kind in ("examples", "addons"):
        for group, config in data.get(kind, {}).items():
            if config.get("visible") is False:
                continue
            items = [item for item in config.get("items", []) if item.get("visible") is not False]
            if not items:
                continue
            result["groups"].append({"type": kind, "name": group, "title": GROUP_NAMES.get(group, group)})
            for item in items:
                name = item["name"]
                path = SOURCE / kind / group / name / "src" / "tcApp.cpp"
                description, controls = header_for(path)
                example = dict(type=kind, group=group, name=name, title=title_for(name),
                               description=description, controls=controls,
                               width=item.get("width", 960), height=item.get("height", 600),
                               webSupported=item.get("webSupported") is not False)
                if item.get("additionalFiles"):
                    example["additionalFiles"] = item["additionalFiles"]
                result["examples"].append(example)
                if not description:
                    missing.append(f"{kind}/{group}/{name}")
    destination = ROOT / "examples" / "catalogue.json"
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(f"Wrote {len(result['examples'])} examples in {len(result['groups'])} groups to {destination.name}")
    print(f"No description found ({len(missing)}):")
    print("\n".join(missing) if missing else "None")


if __name__ == "__main__":
    main()
