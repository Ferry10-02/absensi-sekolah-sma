import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/statistics_model.dart';
import 'core_providers.dart';

class StatisticsNotifier extends AsyncNotifier<AttendanceStatistics> {
  @override
  Future<AttendanceStatistics> build() {
    return ref.read(siswaServiceProvider).getStatistics();
  }

  Future<void> refresh() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getStatistics(),
    );
  }
}

final statisticsProvider =
    AsyncNotifierProvider<StatisticsNotifier, AttendanceStatistics>(
  StatisticsNotifier.new,
);
