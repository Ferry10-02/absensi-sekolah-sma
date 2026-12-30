import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/theme/app_colors.dart';
import '../core/utils/local_notification_service.dart';
import '../models/notification_model.dart';
import '../providers/announcement_provider.dart';
import '../providers/attendance_provider.dart';
import '../providers/auth_provider.dart';
import '../providers/core_providers.dart';
import '../providers/dashboard_provider.dart';
import '../providers/leave_request_provider.dart';
import '../providers/notification_provider.dart';
import '../providers/task_provider.dart';
import 'offline_banner.dart';
import 'premium_ui.dart';

class MainShell extends ConsumerStatefulWidget {
  const MainShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  ConsumerState<MainShell> createState() => _MainShellState();
}

class _MainShellState extends ConsumerState<MainShell>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _tabTransitionController;
  late final Animation<double> _tabFade;
  late final Animation<double> _tabScale;
  late final Animation<Offset> _tabSlide;
  int _lastIndex = 0;

  Timer? _notificationPollTimer;
  bool _isCheckingNotifications = false;
  static const Duration _pollInterval = Duration(seconds: 10);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _lastIndex = widget.navigationShell.currentIndex;
    _tabTransitionController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 200),
      value: 1.0,
    );
    final curved = CurvedAnimation(
      parent: _tabTransitionController,
      curve: Curves.easeOutExpo,
    );
    _tabFade = Tween<double>(begin: 0.40, end: 1.0).animate(curved);
    _tabScale = Tween<double>(begin: 0.97, end: 1.0).animate(curved);
    _tabSlide = Tween<Offset>(
      begin: const Offset(0, 0.032),
      end: Offset.zero,
    ).animate(curved);

    LocalNotificationService.instance.setOnNotificationTap(
      _handleNotificationTap,
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(_initNotificationsAndPoller());
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _startNotificationPoller();
      unawaited(_pollServerNotifications());
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.detached ||
        state == AppLifecycleState.hidden) {
      _notificationPollTimer?.cancel();
      _notificationPollTimer = null;
    }
  }

  @override
  void didUpdateWidget(covariant MainShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    final current = widget.navigationShell.currentIndex;
    if (current != _lastIndex) {
      _lastIndex = current;
      _tabTransitionController.forward(from: 0);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _notificationPollTimer?.cancel();
    LocalNotificationService.instance.setOnNotificationTap(null);
    _tabTransitionController.dispose();
    super.dispose();
  }

  void _handleNotificationTap(String payload) {
    if (!mounted) return;
    if (payload.contains('/attendance')) {
      widget.navigationShell.goBranch(2);
      _lastIndex = 2;
      _tabTransitionController.forward(from: 0);
      unawaited(ref.read(attendanceProvider.notifier).loadActiveSessions());
      return;
    }
    if (payload.contains('/tasks')) {
      ref.invalidate(tasksProvider);
      context.push('/tasks');
      return;
    }
    if (payload.contains('/leave-requests')) {
      ref.invalidate(leaveRequestsProvider);
      context.push('/leave-requests');
      return;
    }
    if (payload.contains('/schedule')) {
      widget.navigationShell.goBranch(1);
      _lastIndex = 1;
      _tabTransitionController.forward(from: 0);
      return;
    }
    context.push('/notifications');
  }

  Future<void> _initNotificationsAndPoller() async {
    if (!mounted) return;
    await LocalNotificationService.instance.requestPermissionIfNeeded();
    if (!mounted) return;
    await _pollServerNotifications(isInitialSync: true);
    if (!mounted) return;
    _startNotificationPoller();
  }

  void _startNotificationPoller() {
    _notificationPollTimer?.cancel();
    _notificationPollTimer = Timer.periodic(_pollInterval, (_) {
      unawaited(_pollServerNotifications());
    });
  }

  SipsiNotificationTopic _resolveTopic(StudentNotification item) {
    final cat = item.category.toLowerCase();
    final link = item.linkTo.toLowerCase();
    final titleLower = item.title.toLowerCase();
    if (cat == 'sesi' ||
        cat == 'izin' ||
        link.contains('attendance') ||
        link.contains('leave') ||
        titleLower.contains('presensi') ||
        titleLower.contains('absensi') ||
        titleLower.contains('izin') ||
        titleLower.contains('sakit')) {
      return SipsiNotificationTopic.presensi;
    }
    if (link.contains('task') ||
        titleLower.contains('tugas') ||
        titleLower.contains('nilai')) {
      return SipsiNotificationTopic.tugas;
    }
    return SipsiNotificationTopic.umum;
  }

  String _resolvePayload(StudentNotification item, SipsiNotificationTopic topic) {
    if (item.linkTo.isNotEmpty) return item.linkTo;
    return switch (topic) {
      SipsiNotificationTopic.presensi => '/attendance',
      SipsiNotificationTopic.tugas => '/tasks',
      SipsiNotificationTopic.umum => '/notifications',
    };
  }

  bool _isRecentNotification(StudentNotification item) {
    final parsed = DateTime.tryParse(item.createdAt);
    if (parsed == null) return false;
    final diffMinutes =
        DateTime.now().toUtc().difference(parsed.toUtc()).inMinutes.abs();
    return diffMinutes <= 10;
  }

  Future<void> _pollServerNotifications({bool isInitialSync = false}) async {
    if (!mounted || _isCheckingNotifications) return;

    final authState = ref.read(authProvider);
    final user = authState.user;
    if (!authState.isAuthenticated || user == null) return;

    final isOnline =
        await ref.read(connectivityServiceProvider).hasConnection();
    if (!mounted || !isOnline) return;

    _isCheckingNotifications = true;
    try {
      final bundle = await ref.read(siswaServiceProvider).getNotifications();
      if (!mounted) return;

      final prefs = await SharedPreferences.getInstance();
      final storageKey = 'sipsi_seen_notif_ids_${user.id}';
      final savedList = prefs.getStringList(storageKey);
      final seenIds = <String>{...?savedList};
      final isFirstRunForUser = savedList == null;

      final unseenUnread = bundle.items
          .where(
            (item) =>
                item.id.isNotEmpty &&
                !item.isRead &&
                !seenIds.contains(item.id),
          )
          .toList();

      List<StudentNotification> toAnnounce = const [];
      if (unseenUnread.isNotEmpty) {
        if (isFirstRunForUser || isInitialSync) {
          // Saat pertama buka aplikasi, hanya tampilkan maks 1 notifikasi baru (<= 10 menit)
          // agar notifikasi lama tidak menumpuk di status bar.
          final fresh = unseenUnread.where(_isRecentNotification).toList();
          if (fresh.isNotEmpty) {
            toAnnounce = [fresh.first];
          }
        } else {
          toAnnounce = unseenUnread.take(3).toList().reversed.toList();
        }
      }

      var hasPresensiUpdate = false;
      var hasTugasUpdate = false;

      for (final item in toAnnounce) {
        final topic = _resolveTopic(item);
        if (topic == SipsiNotificationTopic.presensi) {
          hasPresensiUpdate = true;
        } else if (topic == SipsiNotificationTopic.tugas) {
          hasTugasUpdate = true;
        }
        final rawHash = item.id.hashCode & 0x7FFFFFFF;
        final notifId = rawHash == 0 ? 101 : rawHash;
        await LocalNotificationService.instance.showNotification(
          id: notifId,
          title: item.title,
          body: item.message,
          topic: topic,
          payload: _resolvePayload(item, topic),
        );
      }

      // Simpan semua ID notifikasi terbaru agar tidak muncul ulang berulang kali
      final updatedSeen = <String>{
        ...bundle.items.map((e) => e.id).where((id) => id.isNotEmpty),
        ...seenIds,
      }.take(80).toList();
      await prefs.setStringList(storageKey, updatedSeen);

      if (unseenUnread.isNotEmpty && !isFirstRunForUser && mounted) {
        ref.invalidate(notificationProvider);
        ref.invalidate(announcementsProvider);
        ref.invalidate(dashboardProvider);
        if (hasPresensiUpdate) {
          unawaited(ref.read(attendanceProvider.notifier).loadActiveSessions());
          ref.invalidate(leaveRequestsProvider);
        }
        if (hasTugasUpdate) {
          ref.invalidate(tasksProvider);
        }
      }
    } catch (_) {
      // Polling latar depan aman diabaikan bila jaringan sempat tidak stabil.
    } finally {
      _isCheckingNotifications = false;
    }
  }

  void _onDestinationSelected(int index) {
    HapticFeedback.lightImpact();
    final changed = index != widget.navigationShell.currentIndex;

    widget.navigationShell.goBranch(index, initialLocation: !changed);
    if (changed) {
      _lastIndex = index;
      _tabTransitionController.forward(from: 0);
    }
    if (index == 2) {
      unawaited(ref.read(attendanceProvider.notifier).loadActiveSessions());
    } else if (index == 0) {
      unawaited(ref.read(dashboardProvider.notifier).refresh(silent: true));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final hasLivePendingSession = ref.watch(
      dashboardProvider.select(
        (asyncVal) =>
            asyncVal.asData?.value.activeSessions.any(
              (s) => !s.alreadyCheckedIn,
            ) ??
            false,
      ),
    );

    final current = widget.navigationShell.currentIndex;

    return Scaffold(
      body: Column(
        children: [
          const SafeArea(bottom: false, child: OfflineBanner()),
          Expanded(
            child: FadeTransition(
              opacity: _tabFade,
              child: SlideTransition(
                position: _tabSlide,
                child: ScaleTransition(
                  scale: _tabScale,
                  child: widget.navigationShell,
                ),
              ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
          border: Border(
            top: BorderSide(
              color: isDark
                  ? AppColors.borderDark
                  : AppColors.borderLight.withValues(alpha: 0.9),
              width: 1,
            ),
          ),
          boxShadow: [
            BoxShadow(
              color: const Color(0xFF0F172A)
                  .withValues(alpha: isDark ? 0.40 : 0.08),
              blurRadius: 26,
              offset: const Offset(0, -6),
            ),
          ],
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 6, 8, 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                _NavItem(
                  icon: Icons.home_outlined,
                  activeIcon: Icons.home_rounded,
                  label: 'Beranda',
                  selected: current == 0,
                  onTap: () => _onDestinationSelected(0),
                ),
                _NavItem(
                  icon: Icons.calendar_month_outlined,
                  activeIcon: Icons.calendar_month_rounded,
                  label: 'Jadwal',
                  selected: current == 1,
                  onTap: () => _onDestinationSelected(1),
                ),
                // Tombol Bulat Scan / Presensi Mengambang di Tengah (lebar proporsional agar tombol Jadwal & Riwayat rapi)
                SizedBox(
                  width: 74,
                  child: _FloatingScanCenterButton(
                    selected: current == 2,
                    hasLiveSession: hasLivePendingSession,
                    onTap: () => _onDestinationSelected(2),
                  ),
                ),
                _NavItem(
                  icon: Icons.history_rounded,
                  activeIcon: Icons.history_rounded,
                  label: 'Riwayat',
                  selected: current == 3,
                  onTap: () => _onDestinationSelected(3),
                ),
                _NavItem(
                  icon: Icons.person_outline_rounded,
                  activeIcon: Icons.person_rounded,
                  label: 'Profil',
                  selected: current == 4,
                  onTap: () => _onDestinationSelected(4),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _NavItem extends StatefulWidget {
  const _NavItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final IconData activeIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  State<_NavItem> createState() => _NavItemState();
}

class _NavItemState extends State<_NavItem>
    with SingleTickerProviderStateMixin {
  late final AnimationController _bounceCtrl;

  @override
  void initState() {
    super.initState();
    _bounceCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );
  }

  @override
  void dispose() {
    _bounceCtrl.dispose();
    super.dispose();
  }

  void _handleTap() {
    _bounceCtrl.forward(from: 0);
    widget.onTap();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final activeColor = isDark ? AppColors.primaryLight : AppColors.primary;
    final inactiveColor = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;

    return Expanded(
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: _handleTap,
        child: AnimatedBuilder(
          animation: _bounceCtrl,
          builder: (context, child) {
            final raw = _bounceCtrl.value;
            final scale = (raw > 0.0 && raw < 1.0)
                ? 0.90 + (Curves.elasticOut.transform(raw) * 0.10)
                : 1.0;
            return Transform.scale(scale: scale, child: child);
          },
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 1000),
            curve: Curves.easeOutExpo,
            margin: const EdgeInsets.symmetric(horizontal: 3),
            padding: const EdgeInsets.symmetric(vertical: 7, horizontal: 4),
            decoration: BoxDecoration(
              color: widget.selected
                  ? activeColor.withValues(alpha: isDark ? 0.22 : 0.11)
                  : Colors.transparent,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  widget.selected ? widget.activeIcon : widget.icon,
                  size: 23,
                  color: widget.selected ? activeColor : inactiveColor,
                ),
                const SizedBox(height: 3),
                Text(
                  widget.label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: widget.selected
                        ? FontWeight.w800
                        : FontWeight.w600,
                    color: widget.selected ? activeColor : inactiveColor,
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

class _FloatingScanCenterButton extends StatefulWidget {
  const _FloatingScanCenterButton({
    required this.selected,
    required this.hasLiveSession,
    required this.onTap,
  });

  final bool selected;
  final bool hasLiveSession;
  final VoidCallback onTap;

  @override
  State<_FloatingScanCenterButton> createState() =>
      _FloatingScanCenterButtonState();
}

class _FloatingScanCenterButtonState extends State<_FloatingScanCenterButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _burstController;

  @override
  void initState() {
    super.initState();
    _burstController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    );
  }

  @override
  void dispose() {
    _burstController.dispose();
    super.dispose();
  }

  void _handleTap() {
    HapticFeedback.mediumImpact();
    _burstController.forward(from: 0);
    widget.onTap();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final dockSurface = isDark ? AppColors.surfaceDark : AppColors.surfaceLight;

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: _handleTap,
      child: Transform.translate(
        offset: const Offset(0, -14),
        child: SizedBox(
          height: 54,
          child: Center(
            child: AnimatedBuilder(
              animation: _burstController,
              builder: (context, child) {
                final raw = _burstController.value;
                final bounce = (raw > 0.0 && raw < 1.0)
                    ? 0.86 + (Curves.elasticOut.transform(raw) * 0.14)
                    : 1.0;
                final wave = Curves.easeOutExpo.transform(raw);

                return Stack(
                  clipBehavior: Clip.none,
                  alignment: Alignment.center,
                  children: [
                    // Gelombang cincin cahaya meluas 1 detik saat tombol tengah ditekan
                    if (raw > 0.0 && raw < 1.0)
                      Transform.scale(
                        scale: 0.95 + (wave * 0.65),
                        child: Container(
                          width: 60,
                          height: 60,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.primary.withValues(
                                alpha: (1 - wave) * 0.65,
                              ),
                              width: 2.6,
                            ),
                          ),
                        ),
                      ),
                    Transform.scale(scale: bounce, child: child),
                  ],
                );
              },
              child: Stack(
                clipBehavior: Clip.none,
                alignment: Alignment.center,
                children: [
                  AnimatedContainer(
                    duration: const Duration(milliseconds: 1000),
                    curve: Curves.easeOutExpo,
                    width: 60,
                    height: 60,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Color(0xFF4F8BFF),
                          AppColors.primary,
                          AppColors.primaryDark,
                        ],
                      ),
                      border: Border.all(color: dockSurface, width: 4),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary.withValues(
                            alpha: widget.selected ? 0.52 : 0.38,
                          ),
                          blurRadius: widget.selected ? 22 : 16,
                          spreadRadius: widget.selected ? 1 : -1,
                          offset: const Offset(0, 7),
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.center_focus_weak_rounded,
                      color: Colors.white,
                      size: 27,
                    ),
                  ),
                  if (widget.hasLiveSession)
                    const Positioned(
                      top: 0,
                      right: 0,
                      child: PulsingLiveDot(color: AppColors.hadir, size: 11),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
