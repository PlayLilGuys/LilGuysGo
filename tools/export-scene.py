import json
import math
import os
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector


PROJECT_DIR = Path(__file__).resolve().parents[1]
BLENDER_DIR = PROJECT_DIR / "assets" / "Blender"
SCENE_PATH = Path(os.environ.get("LIL_GUYS_SCENE_PATH", str(BLENDER_DIR / "scene.blend")))
PERSON_PATH = BLENDER_DIR / "person.blend"
DIE_PATH = BLENDER_DIR / "die.blend"
OUTPUT_DIR = PROJECT_DIR / "assets" / "web"
WIZARD_OUTPUT_DIR = OUTPUT_DIR / "wizards"
# Character id (cards.json) -> source blend file
WIZARD_MODELS = {
    "banana": "banana.blend",
    "duck": "duck.blend",
    "dunce": "dunce.blend",
    "gourd": "gourd.blend",
    "trucker": "trucker.blend",
    "wizard": "wiz.blend",
    "worm": "worm.blend",
}
MODEL_PATH = OUTPUT_DIR / "lil-guys-room.glb"
DIE_MODEL_PATH = OUTPUT_DIR / "roll-die.glb"
CONFIG_PATH = OUTPUT_DIR / "scene-config.json"
TABLE_OBJECT_NAME = "Cube.011"
BOARD_OBJECT_NAME = "Plane.007"
CAMERA_MARKER_NAME = "Empty"
LIGHT_OBJECT_NAME = "Light"


def convert_blender_vector(vector):
    return [round(vector.x, 6), round(vector.z, 6), round(-vector.y, 6)]


def convert_blender_quaternion(rotation):
    coordinate_rotation = Quaternion((1, 0, 0), -math.pi / 2)
    converted = coordinate_rotation @ rotation
    return [round(converted.x, 6), round(converted.y, 6),
            round(converted.z, 6), round(converted.w, 6)]


def board_plane_frame(board):
    transform = board.matrix_world.to_3x3()
    axis_x = (transform @ Vector((-1, 0, 0))).normalized()
    axis_y = transform @ Vector((0, -1, 0))
    axis_y -= axis_x * axis_y.dot(axis_x)
    axis_y.normalize()
    normal = axis_x.cross(axis_y).normalized()

    corners = [board.matrix_world @ Vector(corner) for corner in board.bound_box]
    center = sum(corners, Vector()) / len(corners)
    width = max(point.dot(axis_x) for point in corners) - min(
        point.dot(axis_x) for point in corners
    )
    height = max(point.dot(axis_y) for point in corners) - min(
        point.dot(axis_y) for point in corners
    )
    return center, axis_x, axis_y, normal, width, height


def add_players(scene, board):
    with bpy.data.libraries.load(str(PERSON_PATH), link=False) as (source, target):
        target.objects = [name for name in source.objects if name in {"Cube", "Sphere"}]

    player_parts = [obj for obj in target.objects if obj is not None]
    if len(player_parts) != 2:
        raise RuntimeError(f"Expected body and head meshes in {PERSON_PATH}.")

    board_center, axis_x, axis_y, _, width, height = board_plane_frame(board)
    axis = axis_y if height >= width else axis_x
    axis.z = 0
    axis.normalize()
    offset = max(width, height) * 0.5 + 2.4

    for player_index, direction in enumerate((-1, 1), start=1):
        root = bpy.data.objects.new(f"Player_{player_index}", None)
        scene.collection.objects.link(root)
        position = board_center + axis * (offset * direction)
        root.location = (position.x, position.y, 0)
        facing = -axis if direction > 0 else axis
        root.rotation_euler.z = math.atan2(-facing.x, facing.y)

        for part in player_parts:
            copy = part.copy()
            copy.data = part.data
            copy.name = f"Player_{player_index}_{part.name.lower()}"
            scene.collection.objects.link(copy)
            local_location = copy.location.copy()
            local_rotation = copy.rotation_euler.copy()
            local_scale = copy.scale.copy()
            copy.parent = root
            copy.location = local_location
            copy.rotation_euler = local_rotation
            copy.scale = local_scale


def export_die():
    if not DIE_PATH.is_file():
        raise FileNotFoundError(f"Die model not found: {DIE_PATH}")

    bpy.ops.wm.open_mainfile(filepath=str(DIE_PATH))
    die = bpy.data.objects.get("Cube")
    if die is None or die.type != "MESH":
        raise RuntimeError(f"Expected a mesh object named Cube in {DIE_PATH}.")

    bpy.ops.object.select_all(action="DESELECT")
    die.name = "RollDie"
    die.select_set(True)
    bpy.context.view_layer.objects.active = die
    bpy.ops.export_scene.gltf(
        filepath=str(DIE_MODEL_PATH),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_cameras=False,
        export_lights=False,
        export_image_format="AUTO",
    )
    print(f"Exported {DIE_MODEL_PATH}")


def export_wizards():
    WIZARD_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for character_id, blend_name in WIZARD_MODELS.items():
        source = BLENDER_DIR / blend_name
        if not source.is_file():
            raise FileNotFoundError(f"Wizard model not found: {source}")

        bpy.ops.wm.open_mainfile(filepath=str(source))
        meshes = [obj for obj in bpy.data.objects if obj.type == "MESH"]
        if not meshes:
            raise RuntimeError(f"No meshes found in {source}.")
        for obj in bpy.data.objects:
            obj.select_set(obj.type == "MESH")
        bpy.context.view_layer.objects.active = meshes[0]
        destination = WIZARD_OUTPUT_DIR / f"{character_id}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(destination),
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_cameras=False,
            export_lights=False,
            export_image_format="AUTO",
        )
        print(f"Exported {destination}")


def main():
    if not SCENE_PATH.is_file():
        raise FileNotFoundError(f"Blender scene not found: {SCENE_PATH}")
    if not PERSON_PATH.is_file():
        raise FileNotFoundError(f"Player model not found: {PERSON_PATH}")
    if not DIE_PATH.is_file():
        raise FileNotFoundError(f"Die model not found: {DIE_PATH}")

    bpy.ops.wm.open_mainfile(filepath=str(SCENE_PATH))
    scene = bpy.context.scene
    board = bpy.data.objects.get(BOARD_OBJECT_NAME)
    marker = bpy.data.objects.get(CAMERA_MARKER_NAME)
    table = bpy.data.objects.get(TABLE_OBJECT_NAME)
    floor = bpy.data.objects.get("Plane")
    lamp = bpy.data.objects.get(LIGHT_OBJECT_NAME)
    camera = scene.camera
    if (board is None or marker is None or table is None or floor is None or
            lamp is None or lamp.type != "LIGHT" or camera is None):
        raise RuntimeError(
            f"Expected objects {BOARD_OBJECT_NAME}, {CAMERA_MARKER_NAME}, "
            f"{TABLE_OBJECT_NAME}, Plane, {LIGHT_OBJECT_NAME}, and an active camera "
            f"in {SCENE_PATH}."
        )

    board.hide_render = True
    table.name = "coffee_table"
    add_players(scene, board)

    board_center, axis_x, axis_y, board_normal, width, height = board_plane_frame(board)
    axes = [
        convert_blender_vector(axis_x),
        convert_blender_vector(axis_y),
        convert_blender_vector(board_normal),
    ]
    board_up = axis_y
    opening_camera_position = board_center + (
        camera.matrix_world.translation - board_center
    ) * 0.55
    floor_corners = [floor.matrix_world @ Vector(corner) for corner in floor.bound_box]
    floor_minimum = Vector(tuple(min(point[axis] for point in floor_corners) for axis in range(3)))
    floor_maximum = Vector(tuple(max(point[axis] for point in floor_corners) for axis in range(3)))
    floor_margin = 2.0
    opening_camera_position.x = min(
        max(opening_camera_position.x, floor_minimum.x + floor_margin),
        floor_maximum.x - floor_margin,
    )
    opening_camera_position.y = min(
        max(opening_camera_position.y, floor_minimum.y + floor_margin),
        floor_maximum.y - floor_margin,
    )
    opening_camera_target = board_center + board_normal * 1.6
    board_view_target = board_center + board_normal * 1.9
    opening_camera_rotation = (
        opening_camera_target - opening_camera_position
    ).to_track_quat("-Z", "Y")
    opening_camera_right = opening_camera_rotation @ Vector((1, 0, 0))
    opening_camera_target -= opening_camera_right * 4.0
    opening_camera_rotation = (
        opening_camera_target - opening_camera_position
    ).to_track_quat("-Z", "Y")
    marker_offset = marker.matrix_world.translation - board_center
    marker_offset -= board_normal * marker_offset.dot(board_normal)
    camera_direction = board_up.copy()
    if marker_offset.dot(camera_direction) < 0:
        camera_direction.negate()
    camera_destination = board_center + camera_direction * 6.0 + board_normal * 4.4
    config = {
        "board": {
            "center": convert_blender_vector(board_center + Vector((0, 0, 0.05))),
            "width": round(width, 6),
            "height": round(height, 6),
            "axes": axes,
            "tableObject": "coffee_table",
        },
        "lighting": {
            "lampPosition": convert_blender_vector(lamp.matrix_world.translation),
        },
        "camera": {
            "start": convert_blender_vector(opening_camera_position),
            "startRotation": convert_blender_quaternion(opening_camera_rotation),
            "destination": convert_blender_vector(camera_destination),
            "destinationUp": convert_blender_vector(-camera_direction),
            "lookAt": convert_blender_vector(board_view_target),
        },
    }

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in scene.objects:
        if obj.type == "MESH" and obj != board:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = table
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_PATH),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_cameras=False,
        export_lights=True,
        export_image_format="JPEG",
        export_jpeg_quality=85,
    )
    print(f"Exported {MODEL_PATH}")
    print(f"Wrote {CONFIG_PATH}")
    export_die()
    export_wizards()


if __name__ == "__main__":
    main()
