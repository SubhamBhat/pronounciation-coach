from abc import ABC, abstractmethod
import numpy as np

class AlignmentStrategy(ABC):
    """
    Abstract base class for all audio alignment models.
    """
    @abstractmethod
    def align(self, user_audio: np.ndarray, ref_audio: np.ndarray) -> dict:
        """
        Takes two processed audio arrays, compares their features, 
        and returns a dictionary containing the distance and alignment path.
        """
        pass