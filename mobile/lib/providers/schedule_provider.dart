import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_exception.dart';
import '../models/schedule_model.dart';
import 'auth_provider.dart';
import 'core_providers.dart';

class ScheduleState {
  const ScheduleState({
    this.selectedDay = 'ALL',
    this.bundle,
    this.isLoading = true,
    this.errorMessage,
  });

  final String selectedDay;
  final ScheduleBundle? bundle;
  final bool isLoading;
  final String? errorMessage;

  List<ScheduleItem> get filteredSchedules {
    final all = bundle?.schedules ?? const <ScheduleItem>[];
    if (selectedDay == 'ALL') return all;
    return all.where((item) => item.dayName == selectedDay).toList();
  }

  ScheduleState copyWith({
    String? selectedDay,
    ScheduleBundle? bundle,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ScheduleState(
      selectedDay: selectedDay ?? this.selectedDay,
      bundle: bundle ?? this.bundle,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ScheduleNotifier extends Notifier<ScheduleState> {
  @override
  ScheduleState build() {
    Future.microtask(() {
      if (ref.mounted) loadSchedules();
    });
    return const ScheduleState(isLoading: true);
  }

  void selectDay(String day) {
    state = state.copyWith(selectedDay: day);
  }

  Future<void> loadSchedules() async {
    if (!ref.mounted) return;
    state = state.copyWith(isLoading: true, clearError: true);
    final studentId = ref.read(authProvider).user?.studentId ?? '';
    final cache = ref.read(localCacheProvider);

    try {
      final bundle = await ref.read(siswaServiceProvider).getSchedules(day: 'ALL');
      if (!ref.mounted) return;
      if (studentId.isNotEmpty) {
        await cache.saveSchedules(studentId, bundle.toJson());
      }
      if (!ref.mounted) return;
      state = state.copyWith(bundle: bundle, isLoading: false, clearError: true);
    } on ApiException catch (e) {
      if (!ref.mounted) return;
      if (e.isOffline && studentId.isNotEmpty) {
        final cached = await cache.readSchedules(studentId);
        if (!ref.mounted) return;
        if (cached != null) {
          state = state.copyWith(
            bundle: ScheduleBundle.fromJson(cached, isFromCache: true),
            isLoading: false,
            errorMessage:
                'Sedang offline. Menampilkan jadwal tersimpan terakhir.',
          );
          return;
        }
      }
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Gagal memuat jadwal pelajaran.',
      );
    }
  }
}

final scheduleProvider =
    NotifierProvider<ScheduleNotifier, ScheduleState>(ScheduleNotifier.new);
