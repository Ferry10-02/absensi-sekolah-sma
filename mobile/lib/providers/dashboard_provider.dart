import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/dashboard_model.dart';
import 'core_providers.dart';

class DashboardNotifier extends AsyncNotifier<StudentDashboardData> {
  @override
  Future<StudentDashboardData> build() {
    return ref.read(siswaServiceProvider).getDashboard();
  }

  Future<void> refresh({bool silent = false}) async {
    if (!silent || !state.hasValue) {
      state = const AsyncValue.loading();
    }
    final next = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getDashboard(),
    );
    if (!silent || next.hasValue || !state.hasValue) {
      state = next;
    }
  }
}

final dashboardProvider =
    AsyncNotifierProvider<DashboardNotifier, StudentDashboardData>(
  DashboardNotifier.new,
);
