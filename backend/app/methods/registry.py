import importlib
import inspect
import pkgutil
from pathlib import Path

from .base import BaseMethod


def discover_methods() -> dict[str, BaseMethod]:
    """Import method modules and instantiate every concrete method class."""
    methods: dict[str, BaseMethod] = {}
    package = importlib.import_module(__package__)
    for module_info in pkgutil.iter_modules(package.__path__):
        if module_info.name in {"base", "registry"} or module_info.name.startswith("_"):
            continue
        module = importlib.import_module(f"{__package__}.{module_info.name}")
        for _, candidate in inspect.getmembers(module, inspect.isclass):
            if candidate is BaseMethod or not issubclass(candidate, BaseMethod) or inspect.isabstract(candidate):
                continue
            instance = candidate()
            if instance.meta["id"] in methods:
                raise ValueError(f"ID metode duplikat: {instance.meta['id']}")
            methods[instance.meta["id"]] = instance
    return methods


METHODS = discover_methods()
