"""Run with the recording environment. These checks don't load a speech model."""
from pathlib import Path
import sys
import json
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build_voices as booth


class VoiceBuild(unittest.TestCase):
    def test_each_announcer_uses_his_own_reference_and_mix(self):
        rupert, performance, _ = booth.voice_files("rupert")
        walt, prompt, transcript = booth.voice_files("walt")
        self.assertNotEqual(rupert, performance)
        self.assertEqual(walt, prompt)
        self.assertTrue(transcript.strip())
        for clip in (rupert, performance, walt):
            self.assertGreater(sf.info(clip).duration, 1)
        self.assertNotEqual(booth.recipe("A", False), booth.recipe("B", False))

    def test_spoken_words_and_captions(self):
        self.assertEqual(booth.spoken("Rene's bogey."), "Renée's bogey.")
        self.assertEqual(booth.spoken("Lojko in Reidsville."), "Loyko in Reedsville.")
        self.assertEqual(booth.spoken("Renee"), "Renee")
        for units in booth.parse().values():
            for _, _, parts, _ in units:
                for _, _, caption, spoken in parts:
                    if "Rene" in caption:
                        self.assertIn("Renée", spoken)
                    if "bogey" in caption.lower():
                        self.assertIn("bogey", spoken.lower())

    def test_guest_index_matches_recordings_and_spoken_words(self):
        packs = booth.parse()
        data = booth.ROOT / "js" / "data"
        self.assertEqual((data / "guest-lines.js").read_text(encoding="utf8"), booth.guest_index(packs))
        personal = r"(?i)\b(matt|lo[jy]ko|ren[eé]e?|david|graham|ellie|granddad|grandson|police\w*|chief|patrol\w*|retired|shag|dance\w*|captain tom|myrtle|jurisdiction|fat harold|re[ie]dsville|smithfield)\b"
        for n, (name, units) in enumerate(packs.items()):
            source = (data / f"voice-{name}.js").read_text(encoding="utf8")
            pack = json.loads(source.split(f".{name} = ", 1)[1].strip().removesuffix(";"))
            self.assertEqual(len(units), len(pack["units"]))
            offset = 0
            for (pool, _, parts, allowed), row in zip(units, pack["units"]):
                self.assertEqual(pool, row[0])
                self.assertEqual(len(parts), len(row) - 2)
                for j, (who, _, caption, spoken) in enumerate(parts):
                    clip = booth.clip_id(n, offset + j)
                    self.assertEqual(clip, row[2 + j])
                    self.assertEqual([who, caption], pack["clips"][clip][:2])
                    if name != "range" and j < allowed:
                        self.assertNotRegex(caption + " " + spoken, personal)
                offset += len(parts)

    def test_check_does_not_retry_questions_or_transcription_spellings(self):
        job = ("A", False, "A bogey on the eleventh?")
        typical = {("A", False): 120}
        sample = np.zeros(32000)
        sample[:16000] = .2 * np.sin(2 * np.pi * 120 * np.arange(16000) / 16000)
        self.assertEqual(booth.pitch(sample, 16000), 120)
        def check(words):
            return booth.quality(sample, 16000, words, job, typical)[0]
        self.assertEqual(check("A bogie on the 11th?"), 1)
        self.assertLess(check("A bogey on the eleventh…"), .85)
        sample[-320:] = .1
        self.assertLess(check("A bogey on the eleventh."), .85)

    def test_duplicate_line_is_mastered_once_and_replacement_is_detected(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(booth, "REFS", {"A": "test"}, create=True):
            cache = Path(folder)
            raw = cache / "raw"
            raw.mkdir()
            job = ("A", False, "Test.")
            uid = booth.name(*job)
            clip = ("A", False, "Test.", "Test.")
            packs = {"course": [("test", 1, [clip, clip], 2)]}
            file = raw / (uid + ".flac")
            file.with_suffix(".json").write_text('[1, "Test.", 120]')
            sf.write(file, np.zeros(16000), 16000)
            mp3 = cache / "audio.mp3"
            mp3.write_bytes(b"test")
            with patch.object(booth, "encode", return_value=(mp3, 1., -18.)) as encode:
                first = booth.prepare(cache, packs, None)
                self.assertEqual(booth.prepare(cache, packs, None), first)
                self.assertEqual(encode.call_count, 1)
                sf.write(file, np.zeros(32000), 16000)
                booth.prepare(cache, packs, None)
                self.assertEqual(encode.call_count, 2)


if __name__ == "__main__":
    unittest.main()
