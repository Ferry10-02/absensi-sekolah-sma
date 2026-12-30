import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/utils/local_notification_service.dart';
import '../models/task_model.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';
import 'notification_provider.dart';

class TasksNotifier extends AsyncNotifier<List<StudentTaskItem>> {
  @override
  Future<List<StudentTaskItem>> build() {
    return ref.read(siswaServiceProvider).getTasks();
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    final next = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getTasks(),
    );
    if (!ref.mounted) return;
    state = next;
  }

  Future<void> submitTask({
    required String taskId,
    required String answerText,
    String attachmentUrl = '',
    String notes = '',
  }) async {
    final currentTasks = state.asData?.value ?? const <StudentTaskItem>[];
    StudentTaskItem? targetTask;
    for (final item in currentTasks) {
      if (item.id == taskId) {
        targetTask = item;
        break;
      }
    }

    await ref.read(siswaServiceProvider).submitTask(
          taskId: taskId,
          answerText: answerText,
          attachmentUrl: attachmentUrl,
          notes: notes,
        );

    // Tampilkan notifikasi HP langsung setelah tugas berhasil dikirim
    await LocalNotificationService.instance.requestPermissionIfNeeded();
    final taskLabel =
        targetTask != null ? '"${targetTask.title}"' : 'Anda';
    await LocalNotificationService.instance.showTugasNotification(
      title: 'Tugas Berhasil Dikumpulkan',
      body:
          'Jawaban tugas $taskLabel sudah diterima dan diproses AI. Nilai akan tampil setelah di-Share oleh Guru.',
    );

    final updated = await ref.read(siswaServiceProvider).getTasks();
    if (!ref.mounted) return;
    state = AsyncData(updated);
    ref.invalidate(dashboardProvider);
    ref.invalidate(notificationProvider);
  }
}

final tasksProvider =
    AsyncNotifierProvider<TasksNotifier, List<StudentTaskItem>>(
  TasksNotifier.new,
);
