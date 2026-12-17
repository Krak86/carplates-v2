"""Run inside the ALPR image (no extra dependency): `pnpm alpr:test`.

No photo is committed (own photos), so the model case uses a synthetic frame and only checks the plumbing: the real
accuracy is measured by `scripts/eval-vehicle.mjs` on the gitignored `eval/` photos.
"""

import unittest

import numpy as np

import vehicle
from vehicle import Vehicle


def _frame(height: int, width: int, bgr: tuple[int, int, int]) -> np.ndarray:
    frame = np.empty((height, width, 3), dtype=np.uint8)
    frame[:] = bgr
    return frame


class VehicleForPlate(unittest.TestCase):
    def test_picks_the_smallest_vehicle_holding_the_plate_centre(self) -> None:
        big = Vehicle((0, 0, 1000, 800), "truck", 0.9)
        small = Vehicle((300, 300, 700, 700), "car", 0.8)
        far = Vehicle((800, 0, 990, 100), "car", 0.9)
        self.assertEqual(vehicle.vehicle_for_plate((450, 600, 550, 640), [big, small, far]), small)

    def test_none_when_no_vehicle_holds_the_plate(self) -> None:
        self.assertIsNone(vehicle.vehicle_for_plate((900, 900, 950, 920), [Vehicle((0, 0, 100, 100), "car", 0.9)]))
        self.assertIsNone(vehicle.vehicle_for_plate((1, 1, 2, 2), []))


class PlateCast(unittest.TestCase):
    def test_neutral_white_plate_means_no_cast(self) -> None:
        frame = _frame(400, 600, (255, 255, 255))
        self.assertEqual(vehicle.plate_cast(frame, (260, 300, 340, 330)), (0.0, 0.0))

    def test_bluish_white_plate_gives_a_cast_and_dark_plate_is_ignored(self) -> None:
        bluish = _frame(400, 600, (255, 235, 225))  # BGR
        a, b = vehicle.plate_cast(bluish, (260, 300, 340, 330))
        self.assertLess(b, -3.0)
        self.assertEqual(vehicle.plate_cast(_frame(400, 600, (60, 60, 60)), (260, 300, 340, 330)), (0.0, 0.0))


class BodyRgb(unittest.TestCase):
    def test_reads_the_paint_above_the_plate(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))  # BGR: a red car
        result = vehicle.body_rgb(frame, (100, 50, 500, 380), (260, 300, 340, 330))
        self.assertIsNotNone(result)
        rgb, score = result
        self.assertEqual(rgb, (200, 30, 30))
        self.assertGreater(score, 0.9)

    def test_ignores_shadow_and_glare(self) -> None:
        dark = _frame(400, 600, (3, 3, 3))
        self.assertIsNone(vehicle.body_rgb(dark, (100, 50, 500, 380), (260, 300, 340, 330)))
        glare = _frame(400, 600, (255, 255, 255))
        self.assertIsNone(vehicle.body_rgb(glare, (100, 50, 500, 380), (260, 300, 340, 330)))

    def test_none_when_there_is_no_room_above_the_plate(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        self.assertIsNone(vehicle.body_rgb(frame, (100, 0, 500, 380), (260, 0, 340, 20)))

    def test_skips_a_dark_bumper_for_the_paint_above(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        frame[270:300, 100:500] = (25, 25, 25)  # bumper strip right over the plate
        frame[200:270, 100:500] = (30, 30, 200)
        result = vehicle.body_rgb(frame, (100, 50, 500, 380), (260, 300, 340, 330))
        self.assertEqual(result[0], (200, 30, 30))

    def test_dark_grey_car_still_reads_dark(self) -> None:
        frame = _frame(400, 600, (45, 45, 45))
        result = vehicle.body_rgb(frame, (100, 50, 500, 380), (260, 300, 340, 330))
        self.assertIsNotNone(result)
        self.assertEqual(result[0], (45, 45, 45))

    def test_car_band_is_capped_by_the_plate_width_but_a_bus_keeps_full_height(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))  # red paint right above the plate, ground colour higher up
        frame[40:230, 100:500] = (120, 120, 120)
        box, plate = (100, 20, 500, 380), (260, 300, 340, 330)
        self.assertEqual(vehicle.body_rgb(frame, box, plate, "car")[0], (200, 30, 30))
        self.assertNotEqual(vehicle.body_rgb(frame, box, plate, "bus")[0], (200, 30, 30))

    def test_none_under_a_strong_colour_cast(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        frame[300:330, 260:340] = (255, 210, 180)  # a strongly blue-lit "white" plate
        self.assertIsNone(vehicle.body_rgb(frame, (100, 50, 500, 380), (260, 300, 340, 330)))

    def test_does_not_sample_the_plate_itself(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        frame[300:330, 260:340] = (255, 255, 255)  # the plate: white
        result = vehicle.body_rgb(frame, (100, 50, 500, 380), (260, 300, 340, 330))
        self.assertEqual(result[0], (200, 30, 30))


class Decode(unittest.TestCase):
    def _raw(self) -> np.ndarray:
        # The exported head already applies the sigmoid: objectness and class columns are probabilities, 0 = nothing.
        return np.zeros((vehicle._GRID.shape[0], 85), dtype=np.float32)

    def test_decodes_a_car_and_scales_back_to_the_frame(self) -> None:
        raw = self._raw()
        cell = 26 * 52 + 26  # a stride-8 anchor in the middle: grid (x, y) = (26, 26) -> centre (208, 208), clear of every edge
        raw[cell, 0:2] = 0.0
        raw[cell, 2:4] = np.log(40 / 8)  # 40 px wide / tall in the letterboxed input
        raw[cell, 4] = 0.9
        raw[cell, 5 + 2] = 0.9  # COCO car
        found = vehicle.decode(raw, ratio=0.5, frame_size=(832, 832))
        self.assertEqual([v.cls for v in found], ["car"])
        x1, y1, x2, y2 = found[0].box
        self.assertAlmostEqual(x2 - x1, 80, delta=1)  # 40 px / ratio 0.5
        self.assertAlmostEqual(y2 - y1, 80, delta=1)

    def test_ignores_other_classes_and_weak_scores(self) -> None:
        raw = self._raw()
        raw[10, 2:4] = np.log(5.0)
        raw[10, 4] = 0.9
        raw[10, 5 + 0] = 0.9  # COCO person
        raw[20, 2:4] = np.log(5.0)
        raw[20, 4] = 0.4
        raw[20, 5 + 2] = 0.4  # a car, but 0.4 * 0.4 = 0.16 < SCORE_THRESHOLD
        self.assertEqual(vehicle.decode(raw, ratio=1.0, frame_size=(416, 416)), [])


class DescribeVehicle(unittest.TestCase):
    def test_fractions_class_and_paint(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        described = vehicle.describe_vehicle(
            frame, (260, 300, 340, 330), [Vehicle((100, 50, 500, 380), "car", 0.91234)]
        )
        self.assertEqual(described["cls"], "car")
        self.assertEqual(described["clsScore"], 0.912)
        self.assertEqual(described["rgb"], [200, 30, 30])
        self.assertAlmostEqual(described["box"]["x"], 100 / 600)
        self.assertAlmostEqual(described["box"]["h"], 330 / 400)

    def test_no_colour_for_a_motorcycle(self) -> None:
        frame = _frame(400, 600, (30, 30, 200))
        described = vehicle.describe_vehicle(frame, (260, 300, 340, 330), [Vehicle((100, 50, 500, 380), "motorcycle", 0.9)])
        self.assertEqual(described["cls"], "motorcycle")
        self.assertNotIn("rgb", described)

    def test_none_without_a_holding_vehicle_and_no_colour_when_unreadable(self) -> None:
        frame = _frame(400, 600, (3, 3, 3))
        self.assertIsNone(vehicle.describe_vehicle(frame, (260, 300, 340, 330), []))
        described = vehicle.describe_vehicle(frame, (260, 300, 340, 330), [Vehicle((100, 50, 500, 380), "car", 0.9)])
        self.assertEqual(described["cls"], "car")
        self.assertNotIn("rgb", described)


if __name__ == "__main__":
    unittest.main()
