import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/announcement_model.dart';
import 'core_providers.dart';

class AnnouncementsNotifier extends AsyncNotifier<List<StudentAnnouncement>> {
  @override
  Future<List<StudentAnnouncement>> build() {
    return ref.read(siswaServiceProvider).getAnnouncements();
  }

  Future<void> refresh() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getAnnouncements(),
    );
  }
}

final announcementsProvider =
    AsyncNotifierProvider<AnnouncementsNotifier, List<StudentAnnouncement>>(
  AnnouncementsNotifier.new,
);
