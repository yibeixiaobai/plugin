---
name: ae-motion-macros
description: Best practices for building titles, lower thirds, keyframes, easing, and expressions in Adobe After Effects.
---

# Motion Graphics Macro Patterns

- **Lower thirds**: Use `create_lower_third` for quick animated title bars with automatic snappy easing, then fine-tune text position/font via `update_layer`.
- **Title cards**: Use `create_title_card` for centered fade-in/out hero titles with optional solid backgrounds.
- **Transitions**: Combine `apply_transition_macro` (`fade`, `slideUp`, `slideLeft`, `popScale`, `blurReveal`) with `apply_easing` (`snappy` 80%, `smooth` 65%, `easyEase` 33.33%).
- **Expressions**: Prefer `link_properties` for pick-whip relationships, and always call `validate_expression` after writing custom expressions.
- **Audio sync**: Use `analyze_audio_keyframes` to convert soundtrack amplitude into keyframes before linking scale/glow properties.
