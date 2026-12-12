"""Run inside the ALPR image: `pnpm alpr:test`. Plumbing only (no photo is committed); accuracy is measured by `eval-model.mjs`."""

import json
import unittest

import numpy as np

import model_guess
from vehicle import Vehicle


class Preprocess(unittest.TestCase):
    def test_both_towers_give_a_224_tensor(self) -> None:
        crop = np.random.default_rng(0).integers(0, 255, (180, 320, 3), dtype=np.uint8)
        for name in model_guess.SPECS:
            out = model_guess.preprocess(crop, name)
            self.assertEqual(out.shape, (1, 3, 224, 224))
            self.assertEqual(out.dtype, np.float32)

    def test_siglip_maps_white_to_one_and_black_to_minus_one(self) -> None:
        self.assertAlmostEqual(float(model_guess.preprocess(np.full((50, 50, 3), 255, np.uint8), "siglip2").max()), 1.0, places=4)
        self.assertAlmostEqual(float(model_guess.preprocess(np.zeros((50, 50, 3), np.uint8), "siglip2").min()), -1.0, places=4)


class Rank(unittest.TestCase):
    def test_orders_by_best_prompt_and_scores_sum_below_one(self) -> None:
        labels = [{"key": f"m/{i}"} for i in range(4)]
        text = np.zeros((4, 2, 3), dtype=np.float32)
        text[0, 0] = (1, 0, 0)
        text[1, 1] = (0, 1, 0)  # only its second prompt matches
        text[2, 0] = (0, 0, 1)
        text[3, 0] = (0.6, 0.8, 0)
        guesses = model_guess.rank(np.array([0, 1, 0], dtype=np.float32), text, labels)
        self.assertEqual([g.key for g in guesses], ["m/1", "m/3", "m/0"])
        self.assertTrue(guesses[0].score > guesses[1].score > guesses[2].score)
        self.assertLessEqual(sum(g.score for g in guesses), 1.0 + 1e-6)


class PickVehicles(unittest.TestCase):
    def test_keeps_big_cars_trucks_buses_largest_first_and_drops_the_rest(self) -> None:
        frame = (1000, 2000)  # height, width
        vehicles = [
            Vehicle((0, 0, 400, 300), "car", 0.9),
            Vehicle((0, 0, 900, 600), "truck", 0.9),
            Vehicle((0, 0, 50, 50), "car", 0.9),  # too small
            Vehicle((0, 0, 900, 600), "motorcycle", 0.9),  # not a guessed kind
            Vehicle((0, 0, 500, 400), "bus", 0.9),
            Vehicle((0, 0, 300, 200), "car", 0.9),
        ]
        picked = model_guess.pick_vehicles(vehicles, frame)
        self.assertEqual([v.cls for v in picked], ["truck", "bus", "car"])
        self.assertEqual(picked[2].box, (0, 0, 400, 300))


class Files(unittest.TestCase):
    def test_text_embeddings_match_the_labels(self) -> None:
        labels = json.loads((model_guess.MODELS_DIR / "car_labels.json").read_text(encoding="utf-8"))["labels"]
        for name, prompts in (("siglip2", 2), ("clip", 1)):
            _, text = model_guess._labels_and_text(name)
            self.assertEqual(text.shape[:2], (len(labels), prompts))

    def test_a_grey_frame_runs_end_to_end_with_both_towers(self) -> None:
        crop = np.full((300, 400, 3), 128, dtype=np.uint8)
        labels, _ = model_guess._labels_and_text("siglip2")
        keys = {l["key"] for l in labels}
        for name in model_guess.SPECS:
            labels, text = model_guess._labels_and_text(name)
            guesses = model_guess.rank(model_guess.embed(crop, name), text, labels)
            self.assertEqual(len(guesses), 3)
            self.assertTrue(all(g.key in keys for g in guesses))


if __name__ == "__main__":
    unittest.main()
