import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/notification_model.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';

class NotificationNotifier extends AsyncNotifier<NotificationBundle> {
  @override
  Future<NotificationBundle> build() {
    return ref.read(siswaServiceProvider).getNotifications();
  }

  Future<void> refresh() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getNotifications(),
    );
  }

  Future<void> markAsRead(String id) async {
    final current = state.value;
    if (current != null) {
      final updatedItems = current.items
          .map((item) => item.id == id ? item.copyWith(isRead: true) : item)
          .toList();
      state = AsyncValue.data(
        NotificationBundle(
          items: updatedItems,
          unreadCount: updatedItems.where((e) => !e.isRead).length,
        ),
      );
    }

    try {
      await ref.read(siswaServiceProvider).markNotificationRead(id);
      ref.invalidate(dashboardProvider);
    } catch (_) {
      await refresh();
    }
  }

  Future<void> markAllAsRead() async {
    final current = state.value;
    if (current != null) {
      final updatedItems =
          current.items.map((item) => item.copyWith(isRead: true)).toList();
      state = AsyncValue.data(
        NotificationBundle(items: updatedItems, unreadCount: 0),
      );
    }

    try {
      await ref.read(siswaServiceProvider).markAllNotificationsRead();
      ref.invalidate(dashboardProvider);
    } catch (_) {
      await refresh();
    }
  }
}

final notificationProvider =
    AsyncNotifierProvider<NotificationNotifier, NotificationBundle>(
  NotificationNotifier.new,
);
