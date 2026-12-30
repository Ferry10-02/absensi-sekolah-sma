import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../models/announcement_model.dart';
import '../../models/notification_model.dart';
import '../../providers/announcement_provider.dart';
import '../../providers/notification_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  void _openDetail(
    BuildContext context,
    WidgetRef ref,
    StudentNotification item,
  ) {
    if (!item.isRead) {
      ref.read(notificationProvider.notifier).markAsRead(item.id);
    }

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) {
        final theme = Theme.of(sheetContext);
        final catMeta = _CategoryMeta.fromCategory(item.category);
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 42,
                    height: 4.5,
                    decoration: BoxDecoration(
                      color: Colors.grey.withValues(alpha: 0.35),
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: catMeta.color.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(catMeta.icon, size: 14, color: catMeta.color),
                          const SizedBox(width: 5),
                          Text(
                            catMeta.label,
                            style: TextStyle(
                              color: catMeta.color,
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Spacer(),
                    Text(
                      DateFormatter.formatTimestampFull(item.createdAt),
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(
                  item.title,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                    fontSize: 18.5,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  item.message,
                  style: theme.textTheme.bodyMedium?.copyWith(height: 1.55),
                ),
                const SizedBox(height: 22),
                Row(
                  children: [
                    if (item.linkTo == '/attendance' ||
                        item.linkTo == '/schedule' ||
                        item.linkTo == '/tasks') ...[
                      Expanded(
                        child: PrimaryGradientButton(
                          height: 46,
                          onPressed: () {
                            Navigator.of(sheetContext).pop();
                            if (item.linkTo == '/tasks') {
                              context.push('/tasks');
                            } else {
                              context.go(item.linkTo);
                            }
                          },
                          label: item.linkTo == '/attendance'
                              ? 'Buka Presensi'
                              : (item.linkTo == '/tasks'
                                  ? 'Buka Tugas'
                                  : 'Buka Jadwal'),
                        ),
                      ),
                      const SizedBox(width: 10),
                    ],
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () => Navigator.of(sheetContext).pop(),
                        child: const Text('Tutup'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _openAnnouncementDetail(
    BuildContext context,
    StudentAnnouncement item,
  ) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) {
        final theme = Theme.of(sheetContext);
        final color = item.isImportant ? AppColors.alpa : AppColors.primary;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 42,
                    height: 4.5,
                    decoration: BoxDecoration(
                      color: Colors.grey.withValues(alpha: 0.35),
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: color.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.campaign_rounded, size: 14, color: color),
                          const SizedBox(width: 5),
                          Text(
                            item.isImportant
                                ? 'Pengumuman Penting'
                                : 'Pengumuman Sekolah',
                            style: TextStyle(
                              color: color,
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Spacer(),
                    Text(
                      item.targetClassName,
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Text(
                  item.title,
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                    fontSize: 18.5,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  'Oleh ${item.authorName} • ${DateFormatter.formatTimestampFull(item.createdAt)}',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: AppColors.textSecondaryLight,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  item.content,
                  style: theme.textTheme.bodyMedium?.copyWith(height: 1.55),
                ),
                const SizedBox(height: 22),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(sheetContext).pop(),
                    child: const Text('Tutup'),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notifAsync = ref.watch(notificationProvider);
    final announcementsAsync = ref.watch(announcementsProvider);
    final announcements =
        announcementsAsync.asData?.value ?? const <StudentAnnouncement>[];
    final unread = notifAsync.asData?.value.unreadCount ?? 0;

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const Text('Notifikasi'),
            if (unread > 0) ...[
              const SizedBox(width: 8),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '$unread baru',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ],
        ),
        actions: [
          if (unread > 0)
            TextButton(
              key: const Key('mark_all_notifications_read_btn'),
              onPressed: () =>
                  ref.read(notificationProvider.notifier).markAllAsRead(),
              child: const Text(
                'Tandai Semua',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
        ],
      ),
      body: notifAsync.when(
        loading: () => const ListLoadingSkeleton(itemCount: 4),
        error: (err, _) => ErrorStateCard(
          isOffline: err is ApiException && err.isOffline,
          message: err.toString(),
          onRetry: () => ref.read(notificationProvider.notifier).refresh(),
        ),
        data: (bundle) {
          if (bundle.items.isEmpty && announcements.isEmpty) {
            return EmptyStateCard(
              icon: Icons.notifications_none_rounded,
              title: 'Belum Ada Notifikasi',
              message:
                  'Pengumuman sekolah, sesi absensi aktif, dan pembaruan jadwal akan muncul di sini.',
              actionLabel: 'Segarkan',
              onAction: () async {
                await Future.wait([
                  ref.read(notificationProvider.notifier).refresh(),
                  ref.read(announcementsProvider.notifier).refresh(),
                ]);
              },
            );
          }

          return RefreshIndicator(
            color: AppColors.primary,
            onRefresh: () async {
              await Future.wait([
                ref.read(notificationProvider.notifier).refresh(),
                ref.read(announcementsProvider.notifier).refresh(),
              ]);
            },
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              children: [
                if (announcements.isNotEmpty) ...[
                  const SectionHeader(
                    title: 'Pengumuman Sekolah',
                    subtitle: 'Informasi resmi dari Admin & Guru',
                  ),
                  const SizedBox(height: 10),
                  ...announcements.map(
                    (ann) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: SurfaceCard(
                        borderRadius: 18,
                        padding: const EdgeInsets.all(14),
                        onTap: () => _openAnnouncementDetail(context, ann),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            TintedIconBox(
                              icon: Icons.campaign_rounded,
                              color: ann.isImportant
                                  ? AppColors.alpa
                                  : AppColors.primary,
                              size: 40,
                              iconSize: 20,
                              borderRadius: 12,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 7,
                                          vertical: 2,
                                        ),
                                        decoration: BoxDecoration(
                                          color: (ann.isImportant
                                                  ? AppColors.alpa
                                                  : AppColors.primary)
                                              .withValues(alpha: 0.12),
                                          borderRadius:
                                              BorderRadius.circular(999),
                                        ),
                                        child: Text(
                                          ann.isImportant
                                              ? 'PENTING'
                                              : ann.targetClassName,
                                          style: TextStyle(
                                            fontSize: 10,
                                            fontWeight: FontWeight.w800,
                                            color: ann.isImportant
                                                ? AppColors.alpa
                                                : AppColors.primary,
                                          ),
                                        ),
                                      ),
                                      const Spacer(),
                                      Text(
                                        DateFormatter.formatTimestampFull(
                                          ann.createdAt,
                                        ),
                                        style: Theme.of(context)
                                            .textTheme
                                            .bodySmall
                                            ?.copyWith(fontSize: 11),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 5),
                                  Text(
                                    ann.title,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    ann.content,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall
                                        ?.copyWith(height: 1.4),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  if (bundle.items.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    const SectionHeader(
                      title: 'Notifikasi Aktivitas',
                      subtitle: 'Presensi, tugas, izin & jadwal Anda',
                    ),
                    const SizedBox(height: 10),
                  ],
                ],
                ...bundle.items.map(
                  (item) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: _NotificationCard(
                      item: item,
                      onTap: () => _openDetail(context, ref, item),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({required this.item, required this.onTap});

  final StudentNotification item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;
    final catMeta = _CategoryMeta.fromCategory(item.category);

    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(15),
      color: item.isRead
          ? null
          : (isDark
              ? AppColors.surfaceElevatedDark
              : AppColors.primarySoft.withValues(alpha: 0.45)),
      borderColor: item.isRead
          ? null
          : AppColors.primary.withValues(alpha: isDark ? 0.4 : 0.28),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TintedIconBox(
            icon: catMeta.icon,
            color: catMeta.color,
            size: 44,
            iconSize: 21,
            borderRadius: 14,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      catMeta.label,
                      style: TextStyle(
                        color: catMeta.color,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const Spacer(),
                    if (!item.isRead)
                      Container(
                        width: 8.5,
                        height: 8.5,
                        decoration: const BoxDecoration(
                          color: AppColors.primary,
                          shape: BoxShape.circle,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  item.title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: item.isRead ? FontWeight.w700 : FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  item.message,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: secondaryText,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  DateFormatter.formatTimestampFull(item.createdAt),
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: secondaryText,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CategoryMeta {
  const _CategoryMeta({
    required this.label,
    required this.color,
    required this.icon,
  });

  final String label;
  final Color color;
  final IconData icon;

  static _CategoryMeta fromCategory(String category) {
    switch (category) {
      case 'sesi':
        return const _CategoryMeta(
          label: 'Presensi',
          color: AppColors.hadir,
          icon: Icons.my_location_rounded,
        );
      case 'jadwal':
        return const _CategoryMeta(
          label: 'Jadwal',
          color: AppColors.primary,
          icon: Icons.calendar_month_rounded,
        );
      case 'izin':
        return const _CategoryMeta(
          label: 'Status Kehadiran',
          color: AppColors.izin,
          icon: Icons.assignment_turned_in_rounded,
        );
      default:
        return const _CategoryMeta(
          label: 'Pengumuman Sekolah',
          color: AppColors.sakit,
          icon: Icons.campaign_rounded,
        );
    }
  }
}
