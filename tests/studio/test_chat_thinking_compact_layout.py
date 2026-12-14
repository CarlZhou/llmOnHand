"""Responsive contract for the composer Thinking control and the model chip that replaced it."""

from pathlib import Path


REPO = Path(__file__).resolve().parents[2]
COMPOSER_PICKER_TSX = (
    REPO
    / "studio/frontend/src/components/assistant-ui/composer-model-picker/composer-model-picker.tsx"
)
SHARED_TSX = REPO / "studio/frontend/src/features/chat/shared-composer.tsx"
INDEX_CSS = REPO / "studio/frontend/src/index.css"


def test_compare_composer_has_no_thinking_pill():
    # Compare sets thinking per pane (#22318); the compact hooks live on the model chip below.
    source = SHARED_TSX.read_text(encoding = "utf-8")
    assert "llmonhand-thinking-label" not in source
    assert "llmonhand-thinking-caret" not in source
    assert 'data-pill-label="Thinking settings"' not in source


def test_model_chip_keeps_the_compact_hooks():
    source = COMPOSER_PICKER_TSX.read_text(encoding = "utf-8")
    assert '"llmonhand-thinking-pill composer-model-chip' in source
    assert "llmonhand-thinking-label composer-model-chip-name" in source
    assert "llmonhand-thinking-label composer-model-chip-detail" in source
    # The bulb-only chip names its model on hover from this attribute.
    assert "data-pill-label={chipLabel}" in source


def test_narrow_composer_collapses_thinking_to_the_bulb():
    css = INDEX_CSS.read_text(encoding = "utf-8")

    assert css.count("container-type: inline-size;") >= 2
    compact_start = css.index("@container (max-width: 36rem)")
    compact_end = css.index("\t.llmonhand-tick {", compact_start)
    compact_rule = css[compact_start:compact_end]

    assert ".llmonhand-thinking-pill" in compact_rule
    assert "@apply size-8" in compact_rule
    assert ".llmonhand-thinking-label" in compact_rule
    assert ".llmonhand-thinking-caret" in compact_rule
    assert "display: none;" in compact_rule
    # An empty chip keeps "Select model" readable instead of a blank bulb.
    assert ".composer-model-chip-empty .llmonhand-thinking-label" in compact_rule
