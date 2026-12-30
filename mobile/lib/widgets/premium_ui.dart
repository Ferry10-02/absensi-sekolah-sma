import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/theme/app_colors.dart';

/// Animasi masuk halus 1 detik (fade + slide naik ringan) dengan kurva cepat-awal lalu mulus.
class FadeSlideIn extends StatelessWidget {
  const FadeSlideIn({
    super.key,
    required this.child,
    this.duration = const Duration(milliseconds: 1000),
    this.offsetY = 18,
  });

  final Widget child;
  final Duration duration;
  final double offsetY;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0.0, end: 1.0),
      duration: duration,
      curve: Curves.easeOutExpo,
      builder: (context, value, child) {
        return Opacity(
          opacity: value,
          child: Transform.translate(
            offset: Offset(0, (1 - value) * offsetY),
            child: child,
          ),
        );
      },
      child: child,
    );
  }
}

/// Wrapper sentuhan interaktif premium (1 detik):
/// - Efek tekan kenyal (squish ke 0.93) lalu memantul halus (`Curves.elasticOut`)
/// - Kilau cahaya + cincin gelombang meluas saat ditekan
/// - Aksi `onTap` tetap dieksekusi instan tanpa delay.
class BouncyTap extends StatefulWidget {
  const BouncyTap({
    super.key,
    required this.child,
    required this.onTap,
    this.borderRadius = 20,
    this.burstColor,
    this.enableBurst = true,
  });

  final Widget child;
  final VoidCallback? onTap;
  final double borderRadius;
  final Color? burstColor;
  final bool enableBurst;

  @override
  State<BouncyTap> createState() => _BouncyTapState();
}

class _BouncyTapState extends State<BouncyTap>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  bool _isDown = false;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _triggerTap() {
    if (widget.onTap == null) return;
    HapticFeedback.lightImpact();
    _controller.forward(from: 0);
    widget.onTap?.call();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final burst =
        widget.burstColor ?? (isDark ? AppColors.accentCyan : AppColors.primary);

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: widget.onTap == null
          ? null
          : (_) {
              if (mounted) setState(() => _isDown = true);
            },
      onTapUp: widget.onTap == null
          ? null
          : (_) {
              if (mounted) setState(() => _isDown = false);
            },
      onTapCancel: () {
        if (mounted) setState(() => _isDown = false);
      },
      onTap: _triggerTap,
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, child) {
          final raw = _controller.value;
          double bounceScale = 1.0;
          if (_isDown) {
            bounceScale = 0.93;
          } else if (raw > 0.0 && raw < 1.0) {
            // Pantulan kenyal 0.94 -> 1.035 -> 1.0 selama 1 detik
            final elastic = Curves.elasticOut.transform(raw);
            bounceScale = 0.94 + (elastic * 0.06);
          }

          return Transform.scale(
            scale: bounceScale,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(widget.borderRadius),
              child: Stack(
                children: [
                  child!,
                  if (widget.enableBurst && raw > 0.0 && raw < 1.0) ...[
                    // Sapuan kilau diagonal melintasi elemen
                    Positioned.fill(
                      child: IgnorePointer(
                        child: FractionalTranslation(
                          translation: Offset(
                            -1.35 + (Curves.easeOutExpo.transform(raw) * 2.7),
                            0,
                          ),
                          child: Transform.rotate(
                            angle: 0.32,
                            child: Container(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [
                                    Colors.transparent,
                                    burst.withValues(
                                      alpha: (1 - raw) * (isDark ? 0.28 : 0.16),
                                    ),
                                    Colors.transparent,
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                    // Garis tepi menyala lembut lalu pudar
                    Positioned.fill(
                      child: IgnorePointer(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(
                              widget.borderRadius,
                            ),
                            border: Border.all(
                              color: burst.withValues(
                                alpha: (1 - Curves.easeOut.transform(raw)) * 0.55,
                              ),
                              width: 1.8,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          );
        },
        child: widget.child,
      ),
    );
  }
}

/// Kartu modern dengan bayangan lembut, border tipis presisi, dan animasi sentuh kenyal 1 detik.
class SurfaceCard extends StatefulWidget {
  const SurfaceCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.borderRadius = 20,
    this.color,
    this.borderColor,
    this.onTap,
    this.showShadow = true,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double borderRadius;
  final Color? color;
  final Color? borderColor;
  final VoidCallback? onTap;
  final bool showShadow;

  @override
  State<SurfaceCard> createState() => _SurfaceCardState();
}

class _SurfaceCardState extends State<SurfaceCard>
    with SingleTickerProviderStateMixin {
  late final AnimationController _tapController;
  bool _pressed = false;

  @override
  void initState() {
    super.initState();
    _tapController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );
  }

  @override
  void dispose() {
    _tapController.dispose();
    super.dispose();
  }

  void _handleTap() {
    HapticFeedback.selectionClick();
    _tapController.forward(from: 0);
    widget.onTap?.call();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final resolvedBg = widget.color ??
        (isDark ? AppColors.surfaceDark : AppColors.surfaceLight);
    final resolvedBorder = widget.borderColor ??
        (isDark ? AppColors.borderDark : AppColors.borderLight);
    final isInteractive = widget.onTap != null;

    final cardContent = Container(
      decoration: BoxDecoration(
        color: resolvedBg,
        borderRadius: BorderRadius.circular(widget.borderRadius),
        border: Border.all(color: resolvedBorder, width: 1),
        boxShadow: widget.showShadow ? AppColors.cardShadow(isDark) : null,
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(widget.borderRadius),
        clipBehavior: Clip.antiAlias,
        child: isInteractive
            ? Stack(
                children: [
                  InkWell(
                    onHighlightChanged: (v) {
                      if (mounted) setState(() => _pressed = v);
                    },
                    onTap: _handleTap,
                    borderRadius: BorderRadius.circular(widget.borderRadius),
                    child: Padding(padding: widget.padding, child: widget.child),
                  ),
                  // Sapuan cahaya lembut 1 detik saat kartu ditekan
                  Positioned.fill(
                    child: IgnorePointer(
                      child: AnimatedBuilder(
                        animation: _tapController,
                        builder: (context, _) {
                          final v = _tapController.value;
                          if (v <= 0.0 || v >= 1.0) {
                            return const SizedBox.shrink();
                          }
                          final t = Curves.easeOutExpo.transform(v);
                          return FractionalTranslation(
                            translation: Offset(-1.2 + (t * 2.4), 0),
                            child: Container(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [
                                    Colors.transparent,
                                    (isDark ? Colors.white : AppColors.primary)
                                        .withValues(alpha: (1 - t) * 0.14),
                                    Colors.transparent,
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                ],
              )
            : Padding(padding: widget.padding, child: widget.child),
      ),
    );

    if (!isInteractive) return cardContent;

    return AnimatedBuilder(
      animation: _tapController,
      builder: (context, child) {
        final raw = _tapController.value;
        double scale = 1.0;
        if (_pressed) {
          scale = 0.955;
        } else if (raw > 0.0 && raw < 1.0) {
          scale = 0.96 + (Curves.elasticOut.transform(raw) * 0.04);
        }
        return Transform.scale(scale: scale, child: child);
      },
      child: cardContent,
    );
  }
}

/// Header lengkung royal-blue dengan gradasi mesh orb halus khas SIPSI Student.
class GradientHeroHeader extends StatelessWidget {
  const GradientHeroHeader({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.fromLTRB(20, 14, 20, 22),
    this.bottomRadius = 28,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double bottomRadius;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: isDark ? AppColors.heroGradientDark : AppColors.heroGradient,
        borderRadius: BorderRadius.vertical(
          bottom: Radius.circular(bottomRadius),
        ),
        boxShadow: [
          BoxShadow(
            color: AppColors.primaryDark.withValues(
              alpha: isDark ? 0.36 : 0.22,
            ),
            blurRadius: 26,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.vertical(
          bottom: Radius.circular(bottomRadius),
        ),
        child: Stack(
          children: [
            // Ornamen cahaya radial lembut di kanan atas
            Positioned(
              top: -54,
              right: -36,
              child: IgnorePointer(
                child: Container(
                  width: 196,
                  height: 196,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        AppColors.accentCyan.withValues(alpha: 0.20),
                        Colors.white.withValues(alpha: 0.04),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
            ),
            // Ornamen lembut di kiri bawah
            Positioned(
              bottom: -64,
              left: -34,
              child: IgnorePointer(
                child: Container(
                  width: 164,
                  height: 164,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        Colors.white.withValues(alpha: 0.10),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
            ),
            // Garis highlight kaca tipis di bagian paling bawah header
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: IgnorePointer(
                child: Container(
                  height: 1.2,
                  color: Colors.white.withValues(alpha: 0.14),
                ),
              ),
            ),
            SafeArea(
              bottom: false,
              child: Padding(padding: padding, child: child),
            ),
          ],
        ),
      ),
    );
  }
}

/// Tombol ikon frosted-glass seragam untuk bagian kanan header.
class HeroIconButton extends StatelessWidget {
  const HeroIconButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.badgeCount = 0,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final int badgeCount;

  @override
  Widget build(BuildContext context) {
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.16),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: Colors.white.withValues(alpha: 0.24)),
          ),
          child: IconButton(
            tooltip: tooltip,
            color: Colors.white,
            icon: Icon(icon, size: 22),
            onPressed: onPressed,
          ),
        ),
        if (badgeCount > 0)
          Positioned(
            right: -3,
            top: -3,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 5.5, vertical: 2),
              constraints: const BoxConstraints(minWidth: 19),
              decoration: BoxDecoration(
                color: AppColors.alpa,
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: Colors.white, width: 1.5),
              ),
              child: Text(
                badgeCount > 9 ? '9+' : '$badgeCount',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ),
      ],
    );
  }
}

/// Chip filter modern dengan transisi halus, dot warna opsional, dan badge jumlah.
class SleekFilterChip extends StatelessWidget {
  const SleekFilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.dotColor,
    this.count,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? dotColor;
  final int? count;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final activeBg = isDark ? AppColors.primaryLight : AppColors.primary;
    final inactiveBg = isDark ? AppColors.surfaceDark : AppColors.surfaceLight;
    final inactiveBorder = isDark
        ? AppColors.borderDark
        : AppColors.borderLight;
    final inactiveText = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textPrimaryLight;

    return InkWell(
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      borderRadius: BorderRadius.circular(999),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 1000),
        curve: Curves.easeOutExpo,
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7.5),
        decoration: BoxDecoration(
          color: selected ? activeBg : inactiveBg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? activeBg : inactiveBorder,
            width: 1,
          ),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: activeBg.withValues(alpha: 0.28),
                    blurRadius: 10,
                    offset: const Offset(0, 4),
                  ),
                ]
              : null,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (dotColor != null) ...[
              Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(
                  color: selected ? Colors.white : dotColor,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 6),
            ],
            Text(
              label,
              style: TextStyle(
                color: selected ? Colors.white : inactiveText,
                fontSize: 12.5,
                fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
              ),
            ),
            if (count != null) ...[
              const SizedBox(width: 6),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                decoration: BoxDecoration(
                  color: selected
                      ? Colors.white.withValues(alpha: 0.22)
                      : (isDark
                            ? AppColors.surfaceElevatedDark
                            : AppColors.primarySoft),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '$count',
                  style: TextStyle(
                    color: selected
                        ? Colors.white
                        : (isDark ? AppColors.primaryLight : AppColors.primary),
                    fontSize: 10.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Header bagian dengan judul tegas dan tombol aksi pill opsional.
class SectionHeader extends StatelessWidget {
  const SectionHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.actionText,
    this.onAction,
  });

  final String title;
  final String? subtitle;
  final String? actionText;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;
    final accent = isDark ? AppColors.primaryLight : AppColors.primary;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.25,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 2),
                Text(
                  subtitle!,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: secondaryText,
                    fontSize: 12,
                  ),
                ),
              ],
            ],
          ),
        ),
        if (actionText != null && onAction != null)
          InkWell(
            onTap: onAction,
            borderRadius: BorderRadius.circular(999),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: accent.withValues(alpha: isDark ? 0.14 : 0.08),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    actionText!,
                    style: TextStyle(
                      color: accent,
                      fontWeight: FontWeight.w700,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(width: 2),
                  Icon(Icons.chevron_right_rounded, size: 15, color: accent),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// Indikator titik berkedip halus untuk sesi absensi yang sedang berlangsung (LIVE).
class PulsingLiveDot extends StatefulWidget {
  const PulsingLiveDot({
    super.key,
    this.color = AppColors.hadir,
    this.size = 9,
  });

  final Color color;
  final double size;

  @override
  State<PulsingLiveDot> createState() => _PulsingLiveDotState();
}

class _PulsingLiveDotState extends State<PulsingLiveDot>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final glow = 2.0 + (_controller.value * 4.5);
        return Container(
          width: widget.size,
          height: widget.size,
          decoration: BoxDecoration(
            color: widget.color,
            shape: BoxShape.circle,
            boxShadow: [
              BoxShadow(
                color: widget.color.withValues(
                  alpha: 0.55 - (_controller.value * 0.25),
                ),
                blurRadius: glow,
                spreadRadius: _controller.value * 1.6,
              ),
            ],
          ),
        );
      },
    );
  }
}

/// Tombol utama bergradien lembut dengan shadow biru khas brand & tactile press scale.
class PrimaryGradientButton extends StatefulWidget {
  const PrimaryGradientButton({
    super.key,
    required this.onPressed,
    required this.label,
    this.icon,
    this.loading = false,
    this.gradient,
    this.height = 52,
  });

  final VoidCallback? onPressed;
  final String label;
  final IconData? icon;
  final bool loading;
  final Gradient? gradient;
  final double height;

  @override
  State<PrimaryGradientButton> createState() => _PrimaryGradientButtonState();
}

class _PrimaryGradientButtonState extends State<PrimaryGradientButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _shineController;
  bool _pressed = false;

  @override
  void initState() {
    super.initState();
    _shineController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );
  }

  @override
  void dispose() {
    _shineController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final disabled = widget.onPressed == null || widget.loading;
    final activeGradient = widget.gradient ?? AppColors.primaryButtonGradient;

    return AnimatedBuilder(
      animation: _shineController,
      builder: (context, child) {
        final raw = _shineController.value;
        double scale = 1.0;
        if (!disabled && _pressed) {
          scale = 0.945;
        } else if (!disabled && raw > 0.0 && raw < 1.0) {
          scale = 0.95 + (Curves.elasticOut.transform(raw) * 0.05);
        }
        return Transform.scale(scale: scale, child: child);
      },
      child: AnimatedOpacity(
        duration: const Duration(milliseconds: 220),
        opacity: disabled ? 0.62 : 1.0,
        child: Container(
          width: double.infinity,
          height: widget.height,
          decoration: BoxDecoration(
            gradient: disabled
                ? const LinearGradient(
                    colors: [Color(0xFF94A3B8), Color(0xFF64748B)],
                  )
                : activeGradient,
            borderRadius: BorderRadius.circular(16),
            boxShadow: disabled ? null : AppColors.primaryGlow(0.30),
          ),
          child: Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(16),
            clipBehavior: Clip.antiAlias,
            child: Stack(
              children: [
                InkWell(
                  onHighlightChanged: (v) {
                    if (!disabled && mounted) setState(() => _pressed = v);
                  },
                  onTap: disabled
                      ? null
                      : () {
                          HapticFeedback.lightImpact();
                          _shineController.forward(from: 0);
                          widget.onPressed?.call();
                        },
                  child: Center(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (widget.loading)
                            const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.4,
                                color: Colors.white,
                              ),
                            )
                          else if (widget.icon != null)
                            Icon(widget.icon, color: Colors.white, size: 20),
                          if (widget.loading || widget.icon != null)
                            const SizedBox(width: 9),
                          Flexible(
                            child: Text(
                              widget.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w800,
                                fontSize: 14.5,
                                letterSpacing: 0.1,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                // Kilau gloss 1 detik meluncur melintasi tombol saat ditekan
                Positioned.fill(
                  child: IgnorePointer(
                    child: AnimatedBuilder(
                      animation: _shineController,
                      builder: (context, _) {
                        final v = _shineController.value;
                        if (v <= 0.0 || v >= 1.0) {
                          return const SizedBox.shrink();
                        }
                        final t = Curves.easeOutExpo.transform(v);
                        return FractionalTranslation(
                          translation: Offset(-1.3 + (t * 2.6), 0),
                          child: Container(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                colors: [
                                  Colors.white.withValues(alpha: 0.0),
                                  Colors.white
                                      .withValues(alpha: (1 - t) * 0.36),
                                  Colors.white.withValues(alpha: 0.0),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Wadah ikon berwarna lembut untuk kartu dan list item.
class TintedIconBox extends StatelessWidget {
  const TintedIconBox({
    super.key,
    required this.icon,
    required this.color,
    this.size = 42,
    this.iconSize = 20,
    this.borderRadius = 13,
  });

  final IconData icon;
  final Color color;
  final double size;
  final double iconSize;
  final double borderRadius;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: color.withValues(alpha: isDark ? 0.22 : 0.11),
        borderRadius: BorderRadius.circular(borderRadius),
      ),
      child: Icon(icon, color: color, size: iconSize),
    );
  }
}
