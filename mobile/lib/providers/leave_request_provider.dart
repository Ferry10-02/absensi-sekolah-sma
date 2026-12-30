import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/utils/local_notification_service.dart';
import '../models/leave_request_model.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';
import 'notification_provider.dart';

class LeaveRequestsNotifier extends AsyncNotifier<List<StudentLeaveRequest>> {
  @override
  Future<List<StudentLeaveRequest>> build() {
    return ref.read(siswaServiceProvider).getLeaveRequests();
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    final next = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getLeaveRequests(),
    );
    if (!ref.mounted) return;
    state = next;
  }

  Future<StudentLeaveRequest> submitLeave({
    required String type,
    required String date,
    required String reason,
    String attachmentUrl = '',
  }) async {
    final created = await ref.read(siswaServiceProvider).submitLeaveRequest(
          type: type,
          date: date,
          reason: reason,
          attachmentUrl: attachmentUrl,
        );

    final typeLabel = type == 'sakit' ? 'Sakit' : 'Izin';
    await LocalNotificationService.instance.requestPermissionIfNeeded();
    await LocalNotificationService.instance.showPresensiNotification(
      title: 'Pengajuan $typeLabel Terkirim',
      body:
          'Permohonan $typeLabel untuk tanggal $date sudah diteruskan ke Guru kelas Anda. Anda akan mendapat notifikasi saat disetujui.',
      payload: '/leave-requests',
    );

    final updated = await ref.read(siswaServiceProvider).getLeaveRequests();
    if (!ref.mounted) return created;
    state = AsyncData(updated);
    ref.invalidate(dashboardProvider);
    ref.invalidate(notificationProvider);
    return created;
  }
}

final leaveRequestsProvider =
    AsyncNotifierProvider<LeaveRequestsNotifier, List<StudentLeaveRequest>>(
  LeaveRequestsNotifier.new,
);
