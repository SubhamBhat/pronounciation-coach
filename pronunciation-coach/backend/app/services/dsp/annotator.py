import tgt

class PhonemeAnnotator:
    def __init__(self, textgrid_path: str):
        self.textgrid_path = textgrid_path
        self.textgrid = self._load_grid()

    def _load_grid(self):
        try:
            return tgt.io.read_textgrid(self.textgrid_path)
        except Exception as e:
            raise RuntimeError(f"Failed to parse TextGrid: {e}")

    def get_phoneme_sequence(self) -> list:
        phone_tier = self.textgrid.get_tier_by_name('phones')
        phoneme_map = []
        for interval in phone_tier:
            if interval.text.strip() not in ['', 'sp', 'sil']:
                phoneme_map.append({
                    "phoneme": interval.text,
                    "start_time": interval.start_time,
                    "end_time": interval.end_time,
                    "duration": interval.end_time - interval.start_time
                })
        return phoneme_map