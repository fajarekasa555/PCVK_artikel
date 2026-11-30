from abc import ABC, abstractmethod
from pathlib import Path


class BaseMethod(ABC):
    """Common interface for image classification methods."""

    meta: dict

    @abstractmethod
    def fit(self, images, labels) -> None:
        raise NotImplementedError

    @abstractmethod
    def predict(self, image) -> dict:
        raise NotImplementedError

    def pipeline_steps(self, image) -> list[dict]:
        return []

    @abstractmethod
    def save(self, path: str | Path) -> None:
        raise NotImplementedError

    @abstractmethod
    def load(self, path: str | Path) -> None:
        raise NotImplementedError
