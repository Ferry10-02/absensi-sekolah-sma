import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/student_profile.dart';
import '../services/face_recognition_service.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';

class ProfileNotifier extends AsyncNotifier<StudentProfile> {
  @override
  Future<StudentProfile> build() {
    return ref.read(siswaServiceProvider).getProfile();
  }

  Future<void> refresh() async {
    state = const AsyncValue.loading();
    state = await AsyncValue.guard(
      () => ref.read(siswaServiceProvider).getProfile(),
    );
  }

  Future<StudentProfile> updateAllowedFields({
    required String phone,
    required String address,
    required String parentName,
    required String parentPhone,
  }) async {
    final updated = await ref.read(siswaServiceProvider).updateProfile(
          phone: phone,
          address: address,
          parentName: parentName,
          parentPhone: parentPhone,
        );
    state = AsyncValue.data(updated);
    ref.invalidate(dashboardProvider);
    return updated;
  }

  Future<StudentProfile> updateAvatar(String avatarUrl) async {
    final updated = await ref.read(siswaServiceProvider).updateProfile(
          avatarUrl: avatarUrl,
        );
    state = AsyncValue.data(updated);
    ref.invalidate(dashboardProvider);
    return updated;
  }

  Future<void> enrollFace(FaceCaptureResult capture) async {
    await ref.read(siswaServiceProvider).enrollFace(
          descriptor: capture.descriptor,
          livenessPassed: capture.livenessPassed,
          qualityScore: capture.qualityScore,
        );
    await refresh();
    ref.invalidate(dashboardProvider);
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) {
    return ref.read(authServiceProvider).changePassword(
          currentPassword: currentPassword,
          newPassword: newPassword,
        );
  }
}

final profileProvider =
    AsyncNotifierProvider<ProfileNotifier, StudentProfile>(
  ProfileNotifier.new,
);
