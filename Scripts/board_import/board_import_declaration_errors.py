"""The error every board declaration reader raises."""

from __future__ import annotations


class DeclarationError(ValueError):
    """A board's declaration is missing, incomplete or self-contradictory.

    The message names the field and the file.
    """
