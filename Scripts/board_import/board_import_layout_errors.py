"""The error the layout importer raises."""

from __future__ import annotations


class LayoutImportError(RuntimeError):
    """A layout source cannot be read or assigned to halves.

    The message names the board or the file and the reason.
    """
