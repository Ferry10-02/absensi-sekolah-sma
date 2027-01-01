import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/gallery_picker.dart';
import '../../core/utils/local_notification_service.dart';
import '../../models/student_profile.dart';
import '../../providers/auth_provider.dart';
import '../../providers/biometric_provider.dart';
import '../../providers/profile_provider.dart';
import '../../providers/theme_provider.dart';
import '../../services/biometric_auth_service.dart';
import '../../services/face_recognition_service.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';
import '../attendance/face_camera_screen.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  ImageProvider? _resolveAvatarImage(String avatarUrl) {
    final trimmed = avatarUrl.trim();
    if (trimmed.isEmpty) return null;
    final bytes = GalleryPicker.decodeDataUrlBytes(trimmed);
    if (bytes != null && bytes.isNotEmpty) {
      return MemoryImage(bytes);
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return NetworkImage(trimmed);
    }
    return null;
  }

  Future<void> _showAvatarOptions(
    BuildContext context,
    WidgetRef ref,
    StudentProfile profile,
  ) async {
    await showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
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
              const SizedBox(height: 14),
              Text(
                'Foto Profil Siswa',
                style: Theme.of(sheetContext).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
              ),
              const SizedBox(height: 6),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const CircleAvatar(
                  backgroundColor: Color(0xFFE0EAFF),
                  child: Icon(
                    Icons.photo_library_rounded,
                    color: AppColors.primary,
                  ),
                ),
                title: const Text(
                  'Pilih Foto dari Galeri HP',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: const Text(
                  'Otomatis dikompres agar ringan & cepat disimpan',
                ),
                onTap: () async {
                  Navigator.of(sheetContext).pop();
                  final picked = await GalleryPicker.pickImageFromGallery();
                  if (picked == null) return;
                  if (!context.mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Menyimpan foto profil...'),
                      duration: Duration(seconds: 2),
                    ),
                  );
                  try {
                    await ref
                        .read(profileProvider.notifier)
                        .updateAvatar(picked.dataUrl);
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text(
                            'Foto profil berhasil diperbarui (${picked.readableSize}).',
                          ),
                        ),
                      );
                    }
                  } catch (e) {
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                          content: Text('Gagal memperbarui foto: $e'),
                        ),
                      );
                    }
                  }
                },
              ),
              if (profile.avatarUrl.trim().isNotEmpty)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const CircleAvatar(
                    backgroundColor: Color(0xFFFEE2E2),
                    child: Icon(
                      Icons.delete_outline_rounded,
                      color: AppColors.alpa,
                    ),
                  ),
                  title: const Text(
                    'Hapus Foto Profil',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: AppColors.alpa,
                    ),
                  ),
                  subtitle: const Text('Kembali menampilkan inisial nama'),
                  onTap: () async {
                    Navigator.of(sheetContext).pop();
                    try {
                      await ref
                          .read(profileProvider.notifier)
                          .updateAvatar('');
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Foto profil berhasil dihapus.'),
                          ),
                        );
                      }
                    } catch (e) {
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(content: Text('Gagal menghapus foto: $e')),
                        );
                      }
                    }
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _showEditProfileDialog(
    BuildContext context,
    WidgetRef ref,
    StudentProfile profile,
  ) async {
    final phoneCtrl = TextEditingController(text: profile.phone);
    final addressCtrl = TextEditingController(text: profile.address);
    final parentNameCtrl = TextEditingController(text: profile.parentName);
    final parentPhoneCtrl = TextEditingController(text: profile.parentPhone);
    final formKey = GlobalKey<FormState>();
    var saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setLocalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            12,
            20,
            MediaQuery.of(sheetContext).viewInsets.bottom + 24,
          ),
          child: SingleChildScrollView(
            child: Form(
              key: formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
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
                  Text(
                    'Edit Informasi Kontak & Wali',
                    style: Theme.of(sheetContext).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w800, fontSize: 18.5),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'NIS, NISN, Kelas, Email, dan Role dikelola oleh Admin Sekolah.',
                    style: Theme.of(sheetContext).textTheme.bodySmall
                        ?.copyWith(color: AppColors.textSecondaryLight),
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: phoneCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Nomor HP Siswa',
                      prefixIcon: Icon(Icons.phone_outlined),
                    ),
                    keyboardType: TextInputType.phone,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: addressCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Alamat Domisili',
                      prefixIcon: Icon(Icons.home_outlined),
                    ),
                    maxLines: 2,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: parentNameCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Nama Orang Tua / Wali',
                      prefixIcon: Icon(Icons.family_restroom_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: parentPhoneCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Nomor HP Orang Tua / Wali',
                      prefixIcon: Icon(Icons.contact_phone_outlined),
                    ),
                    keyboardType: TextInputType.phone,
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: saving
                              ? null
                              : () => Navigator.of(sheetContext).pop(),
                          child: const Text('Batal'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: PrimaryGradientButton(
                          height: 48,
                          loading: saving,
                          onPressed: saving
                              ? null
                              : () async {
                                  if (!(formKey.currentState?.validate() ??
                                      false)) {
                                    return;
                                  }
                                  setLocalState(() => saving = true);
                                  try {
                                    await ref
                                        .read(profileProvider.notifier)
                                        .updateAllowedFields(
                                          phone: phoneCtrl.text,
                                          address: addressCtrl.text,
                                          parentName: parentNameCtrl.text,
                                          parentPhone: parentPhoneCtrl.text,
                                        );
                                    if (sheetContext.mounted) {
                                      Navigator.of(sheetContext).pop();
                                    }
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
                                            const SnackBar(
                                              content: Text(
                                                'Profil berhasil diperbarui.',
                                              ),
                                            ),
                                          );
                                    }
                                  } catch (e) {
                                    setLocalState(() => saving = false);
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(content: Text(e.toString())),
                                      );
                                    }
                                  }
                                },
                          label: 'Simpan',
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );

    Future<void>.delayed(const Duration(milliseconds: 450), () {
      phoneCtrl.dispose();
      addressCtrl.dispose();
      parentNameCtrl.dispose();
      parentPhoneCtrl.dispose();
    });
  }

  Future<void> _showChangePasswordDialog(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final currentCtrl = TextEditingController();
    final newCtrl = TextEditingController();
    final confirmCtrl = TextEditingController();
    final formKey = GlobalKey<FormState>();
    var saving = false;
    var obscure = true;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setLocalState) => Padding(
          padding: EdgeInsets.fromLTRB(
            20,
            12,
            20,
            MediaQuery.of(sheetContext).viewInsets.bottom + 24,
          ),
          child: SingleChildScrollView(
            child: Form(
              key: formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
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
                  Text(
                    'Ubah Kata Sandi',
                    style: Theme.of(sheetContext).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w800, fontSize: 18.5),
                  ),
                  const SizedBox(height: 14),
                  TextFormField(
                    controller: currentCtrl,
                    obscureText: obscure,
                    decoration: const InputDecoration(
                      labelText: 'Kata Sandi Saat Ini',
                      prefixIcon: Icon(Icons.lock_outline_rounded),
                    ),
                    validator: (v) => (v == null || v.length < 6)
                        ? 'Minimal 6 karakter.'
                        : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: newCtrl,
                    obscureText: obscure,
                    decoration: InputDecoration(
                      labelText: 'Kata Sandi Baru',
                      helperText:
                          'Minimal 8 karakter, kombinasi huruf & angka.',
                      prefixIcon: const Icon(Icons.vpn_key_outlined),
                      suffixIcon: IconButton(
                        icon: Icon(
                          obscure
                              ? Icons.visibility_outlined
                              : Icons.visibility_off_outlined,
                        ),
                        onPressed: () =>
                            setLocalState(() => obscure = !obscure),
                      ),
                    ),
                    validator: (v) {
                      final val = v ?? '';
                      if (val.length < 8) return 'Minimal 8 karakter.';
                      if (!RegExp(r'[A-Za-z]').hasMatch(val) ||
                          !RegExp(r'[0-9]').hasMatch(val)) {
                        return 'Wajib mengandung huruf dan angka.';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: confirmCtrl,
                    obscureText: obscure,
                    decoration: const InputDecoration(
                      labelText: 'Konfirmasi Kata Sandi Baru',
                      prefixIcon: Icon(Icons.check_circle_outline_rounded),
                    ),
                    validator: (v) => v != newCtrl.text
                        ? 'Konfirmasi kata sandi tidak cocok.'
                        : null,
                  ),
                  const SizedBox(height: 20),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: saving
                              ? null
                              : () => Navigator.of(sheetContext).pop(),
                          child: const Text('Batal'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: PrimaryGradientButton(
                          height: 48,
                          loading: saving,
                          onPressed: saving
                              ? null
                              : () async {
                                  if (!(formKey.currentState?.validate() ??
                                      false)) {
                                    return;
                                  }
                                  setLocalState(() => saving = true);
                                  try {
                                    await ref
                                        .read(profileProvider.notifier)
                                        .changePassword(
                                          currentPassword: currentCtrl.text,
                                          newPassword: newCtrl.text,
                                        );
                                    if (sheetContext.mounted) {
                                      Navigator.of(sheetContext).pop();
                                    }
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'Kata sandi berhasil diperbarui.',
                                          ),
                                        ),
                                      );
                                    }
                                  } catch (e) {
                                    setLocalState(() => saving = false);
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        SnackBar(content: Text(e.toString())),
                                      );
                                    }
                                  }
                                },
                          label: 'Perbarui',
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );

    Future<void>.delayed(const Duration(milliseconds: 450), () {
      currentCtrl.dispose();
      newCtrl.dispose();
      confirmCtrl.dispose();
    });
  }

  Future<void> _confirmLogout(BuildContext context, WidgetRef ref) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Row(
          children: [
            TintedIconBox(
              icon: Icons.logout_rounded,
              color: AppColors.alpa,
              size: 38,
              iconSize: 20,
              borderRadius: 11,
            ),
            SizedBox(width: 12),
            Expanded(
              child: Text(
                'Keluar dari SIPSI?',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
        content: const Text(
          'Token login Anda akan dihapus dari perangkat ini. Anda harus masuk kembali untuk melakukan presensi.',
          style: TextStyle(height: 1.45),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Batal'),
          ),
          FilledButton(
            key: const Key('confirm_logout_btn'),
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.alpa,
              minimumSize: const Size(96, 42),
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Keluar'),
          ),
        ],
      ),
    );

    if (ok == true) {
      await ref.read(authProvider.notifier).logout();
    }
  }

  Future<void> _handleFaceEnroll(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final capture = await Navigator.of(
      context,
      rootNavigator: true,
    ).push<FaceCaptureResult>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const FaceCameraScreen(
          mode: FaceCameraMode.enroll,
        ),
      ),
    );
    if (capture == null || !context.mounted) return;
    try {
      await ref.read(profileProvider.notifier).enrollFace(capture);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Data wajah berhasil didaftarkan.'),
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString())),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(profileProvider);
    final themeMode = ref.watch(themeModeProvider);
    final bioState = ref.watch(biometricQuickLoginProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgColor = isDark ? AppColors.backgroundDark : const Color(0xFFF8FAFC);
    final cardColor = isDark ? AppColors.surfaceDark : Colors.white;
    final borderColor = isDark ? AppColors.borderDark : const Color(0xFFE6ECF5);
    final titleColor =
        isDark ? AppColors.textPrimaryDark : AppColors.textPrimaryLight;
    final subtitleColor =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;
    final innerBoxColor =
        isDark ? AppColors.surfaceElevatedDark : const Color(0xFFF5F8FC);
    final bioEnabled = bioState.isEnabledForEmail(
      profileAsync.asData?.value.email ?? '',
    );

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: bgColor,
        body: profileAsync.when(
          loading: () => const ListLoadingSkeleton(itemCount: 4),
          error: (err, _) => SafeArea(
            child: ErrorStateCard(
              isOffline: err is ApiException && err.isOffline,
              message: err.toString(),
              onRetry: () => ref.read(profileProvider.notifier).refresh(),
            ),
          ),
          data: (profile) {
            final isFaceEnrolled = profile.faceEnrollmentStatus == 'terdaftar';
            final avatarImage = _resolveAvatarImage(profile.avatarUrl);

            return RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () async {
                await ref.read(profileProvider.notifier).refresh();
                await ref.read(biometricQuickLoginProvider.notifier).refresh();
              },
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                child: SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(18, 12, 18, 40),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // Header bersih sesuai desain referensi
                        Row(
                          children: [
                            InkWell(
                              onTap: () {
                                if (Navigator.of(context).canPop()) {
                                  Navigator.of(context).pop();
                                } else {
                                  context.go('/dashboard');
                                }
                              },
                              borderRadius: BorderRadius.circular(999),
                              child: Container(
                                width: 42,
                                height: 42,
                                decoration: BoxDecoration(
                                  color: cardColor,
                                  shape: BoxShape.circle,
                                  border: Border.all(color: borderColor),
                                ),
                                child: Icon(
                                  Icons.arrow_back_rounded,
                                  size: 20,
                                  color: titleColor,
                                ),
                              ),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Profil Siswa',
                                    style: TextStyle(
                                      fontSize: 21,
                                      fontWeight: FontWeight.w800,
                                      color: titleColor,
                                      letterSpacing: -0.3,
                                    ),
                                  ),
                                  const SizedBox(height: 1),
                                  Text(
                                    'Akun siswa dan preferensi aplikasi',
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      color: subtitleColor,
                                      fontWeight: FontWeight.w500,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 20),

                        // Card 1: Identitas Siswa (Avatar + Nama + Sekolah + NIS/NISN/Kelas)
                        Container(
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            color: cardColor,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: borderColor),
                            boxShadow: AppColors.cardShadow(isDark),
                          ),
                          child: Column(
                            children: [
                              Row(
                                children: [
                                  GestureDetector(
                                    onTap: () => _showAvatarOptions(
                                      context,
                                      ref,
                                      profile,
                                    ),
                                    child: Container(
                                      width: 78,
                                      height: 78,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: isDark
                                            ? AppColors.primary
                                                .withValues(alpha: 0.22)
                                            : const Color(0xFFDBEAFE),
                                        image: avatarImage != null
                                            ? DecorationImage(
                                                image: avatarImage,
                                                fit: BoxFit.cover,
                                              )
                                            : null,
                                      ),
                                      child: avatarImage == null
                                          ? Center(
                                              child: Text(
                                                profile.initials,
                                                style: TextStyle(
                                                  fontSize: 24,
                                                  fontWeight: FontWeight.w800,
                                                  color: isDark
                                                      ? AppColors.primaryLight
                                                      : AppColors.primary,
                                                ),
                                              ),
                                            )
                                          : null,
                                    ),
                                  ),
                                  const SizedBox(width: 16),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          profile.name,
                                          maxLines: 2,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 17,
                                            fontWeight: FontWeight.w800,
                                            color: titleColor,
                                            height: 1.25,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          'SMAN 1 Bojonegara',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: TextStyle(
                                            fontSize: 13.5,
                                            color: subtitleColor,
                                            fontWeight: FontWeight.w500,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 16),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.symmetric(
                                  vertical: 12,
                                  horizontal: 14,
                                ),
                                decoration: BoxDecoration(
                                  color: innerBoxColor,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: Row(
                                  children: [
                                    _CompactInfo(
                                      label: 'NIS',
                                      value: profile.nis.isEmpty
                                          ? '-'
                                          : profile.nis,
                                    ),
                                    _CompactInfo(
                                      label: 'NISN',
                                      value: profile.nisn.isEmpty
                                          ? '-'
                                          : profile.nisn,
                                    ),
                                    _CompactInfo(
                                      label: 'Kelas',
                                      value: profile.className.isEmpty
                                          ? '-'
                                          : profile.className,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),

                        // Card 2: Data Wajah + Tombol Daftar Ulang Wajah
                        Container(
                          key: const Key('profile_face_enroll_tile'),
                          padding: const EdgeInsets.all(18),
                          decoration: BoxDecoration(
                            color: cardColor,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: borderColor),
                            boxShadow: AppColors.cardShadow(isDark),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Icon(
                                    Icons.center_focus_weak_rounded,
                                    size: 22,
                                    color: titleColor,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          'Data Wajah',
                                          style: TextStyle(
                                            fontSize: 15,
                                            fontWeight: FontWeight.w800,
                                            color: titleColor,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          isFaceEnrolled
                                              ? 'Terdaftar'
                                              : 'Belum terdaftar',
                                          style: TextStyle(
                                            fontSize: 13,
                                            color: isFaceEnrolled
                                                ? subtitleColor
                                                : AppColors.terlambat,
                                            fontWeight: FontWeight.w500,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 14),
                              SizedBox(
                                height: 48,
                                child: OutlinedButton(
                                  onPressed: () =>
                                      _handleFaceEnroll(context, ref),
                                  style: OutlinedButton.styleFrom(
                                    backgroundColor: isDark
                                        ? AppColors.primary
                                            .withValues(alpha: 0.16)
                                        : const Color(0xFFEFF6FF),
                                    foregroundColor: isDark
                                        ? AppColors.primaryLight
                                        : AppColors.primary,
                                    side: BorderSide(
                                      color: isDark
                                          ? AppColors.primary
                                              .withValues(alpha: 0.35)
                                          : const Color(0xFFBFDBFE),
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                  ),
                                  child: Text(
                                    isFaceEnrolled
                                        ? 'Daftar Ulang Wajah'
                                        : 'Daftarkan Wajah',
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),

                        // Card 3: Preferensi & Keamanan (Mode Gelap, Login Biometrik, Ganti Kata Sandi, dll.)
                        Container(
                          decoration: BoxDecoration(
                            color: cardColor,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: borderColor),
                            boxShadow: AppColors.cardShadow(isDark),
                          ),
                          child: Column(
                            children: [
                              _CleanSwitchRow(
                                icon: Icons.dark_mode_outlined,
                                label: 'Mode Gelap',
                                value: themeMode == ThemeMode.dark,
                                onChanged: (val) {
                                  HapticFeedback.selectionClick();
                                  ref
                                      .read(themeModeProvider.notifier)
                                      .toggleDark(val);
                                },
                              ),
                              Divider(
                                height: 1,
                                thickness: 1,
                                color: borderColor,
                                indent: 18,
                                endIndent: 18,
                              ),
                              _CleanSwitchRow(
                                key: const Key('profile_biometric_switch_tile'),
                                icon: bioState.capability.modality ==
                                        BiometricModality.face
                                    ? Icons.face_rounded
                                    : Icons.fingerprint_rounded,
                                label: 'Login Biometrik',
                                value: bioEnabled,
                                onChanged: (enabled) async {
                                  HapticFeedback.selectionClick();
                                  if (!bioState.capability.isSupported) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Perangkat ini belum mendukung login biometrik.',
                                        ),
                                      ),
                                    );
                                    return;
                                  }
                                  if (bioState.capability.needsEnrollment) {
                                    ref
                                        .read(
                                          biometricQuickLoginProvider.notifier,
                                        )
                                        .openSettings();
                                    return;
                                  }
                                  if (enabled) {
                                    final res = await ref
                                        .read(
                                          biometricQuickLoginProvider.notifier,
                                        )
                                        .enableForCurrentUser(
                                          email: profile.email,
                                          name: profile.name,
                                        );
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
                                        SnackBar(content: Text(res.message)),
                                      );
                                    }
                                  } else {
                                    await ref
                                        .read(
                                          biometricQuickLoginProvider.notifier,
                                        )
                                        .disable();
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
                                        SnackBar(
                                          content: Text(
                                            'Login cepat ${bioState.capability.shortLabel} dinonaktifkan.',
                                          ),
                                        ),
                                      );
                                    }
                                  }
                                },
                              ),
                              Divider(
                                height: 1,
                                thickness: 1,
                                color: borderColor,
                                indent: 18,
                                endIndent: 18,
                              ),
                              _CleanNavRow(
                                key: const Key('profile_change_password_tile'),
                                icon: Icons.lock_outline_rounded,
                                label: 'Ganti Kata Sandi',
                                onTap: () =>
                                    _showChangePasswordDialog(context, ref),
                              ),
                              Divider(
                                height: 1,
                                thickness: 1,
                                color: borderColor,
                                indent: 18,
                                endIndent: 18,
                              ),
                              _CleanNavRow(
                                key: const Key('profile_edit_btn'),
                                icon: Icons.contact_phone_outlined,
                                label: 'Informasi Kontak & Wali',
                                onTap: () => _showEditProfileDialog(
                                  context,
                                  ref,
                                  profile,
                                ),
                              ),
                              Divider(
                                height: 1,
                                thickness: 1,
                                color: borderColor,
                                indent: 18,
                                endIndent: 18,
                              ),
                              _CleanNavRow(
                                icon: Icons.notifications_none_rounded,
                                label: 'Notifikasi HP',
                                onTap: () async {
                                  await LocalNotificationService.instance
                                      .requestPermissionIfNeeded(force: true);
                                  await LocalNotificationService.instance
                                      .showPresensiNotification(
                                    title: 'Notifikasi SIPSI Student Aktif',
                                    body:
                                        'Pemberitahuan Presensi & Tugas dari Guru akan langsung muncul di HP Anda.',
                                  );
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Notifikasi uji dikirim ke bilah atas HP Anda.',
                                        ),
                                      ),
                                    );
                                  }
                                },
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 18),

                        // Tombol Keluar dari Akun
                        OutlinedButton.icon(
                          key: const Key('profile_logout_btn'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.alpa,
                            backgroundColor: AppColors.alpa.withValues(
                              alpha: isDark ? 0.14 : 0.05,
                            ),
                            side: BorderSide(
                              color: AppColors.alpa.withValues(alpha: 0.30),
                            ),
                            minimumSize: const Size.fromHeight(48),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                          onPressed: () => _confirmLogout(context, ref),
                          icon: const Icon(Icons.logout_rounded, size: 19),
                          label: const Text(
                            'Keluar dari Akun',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _CompactInfo extends StatelessWidget {
  const _CompactInfo({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Expanded(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                color: isDark
                    ? AppColors.textSecondaryDark
                    : AppColors.textSecondaryLight,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w800,
                color: isDark
                    ? AppColors.textPrimaryDark
                    : AppColors.textPrimaryLight,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CleanSwitchRow extends StatelessWidget {
  const _CleanSwitchRow({
    super.key,
    required this.icon,
    required this.label,
    required this.value,
    required this.onChanged,
  });

  final IconData icon;
  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final textColor =
        isDark ? AppColors.textPrimaryDark : AppColors.textPrimaryLight;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
      child: Row(
        children: [
          Icon(icon, size: 22, color: textColor),
          const SizedBox(width: 14),
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: textColor,
              ),
            ),
          ),
          Switch(
            value: value,
            onChanged: onChanged,
            activeThumbColor: Colors.white,
            activeTrackColor: AppColors.primary,
            inactiveThumbColor: Colors.white,
            inactiveTrackColor:
                isDark ? const Color(0xFF334155) : const Color(0xFF64748B),
            trackOutlineColor: WidgetStateProperty.all(Colors.transparent),
          ),
        ],
      ),
    );
  }
}

class _CleanNavRow extends StatelessWidget {
  const _CleanNavRow({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final textColor =
        isDark ? AppColors.textPrimaryDark : AppColors.textPrimaryLight;
    final chevronColor =
        isDark ? AppColors.textSecondaryDark : const Color(0xFF475569);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
        child: Row(
          children: [
            Icon(icon, size: 22, color: textColor),
            const SizedBox(width: 14),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: textColor,
                ),
              ),
            ),
            Icon(Icons.chevron_right_rounded, size: 22, color: chevronColor),
          ],
        ),
      ),
    );
  }
}
