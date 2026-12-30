import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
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

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profileAsync = ref.watch(profileProvider);
    final themeMode = ref.watch(themeModeProvider);
    final bioState = ref.watch(biometricQuickLoginProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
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
            return RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () async {
                await ref.read(profileProvider.notifier).refresh();
                await ref.read(biometricQuickLoginProvider.notifier).refresh();
              },
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Hero Identitas Siswa (Digital Student ID Card)
                    GradientHeroHeader(
                      bottomRadius: 30,
                      padding: const EdgeInsets.fromLTRB(20, 12, 20, 26),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              const Expanded(
                                child: Text(
                                  'Profil Siswa',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 21,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.3,
                                  ),
                                ),
                              ),
                              HeroIconButton(
                                tooltip: 'Segarkan profil',
                                icon: Icons.refresh_rounded,
                                onPressed: () => ref
                                    .read(profileProvider.notifier)
                                    .refresh(),
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          GestureDetector(
                            onTap: () =>
                                _showAvatarOptions(context, ref, profile),
                            child: Stack(
                              clipBehavior: Clip.none,
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(3.5),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: Colors.white.withValues(
                                        alpha: 0.55,
                                      ),
                                      width: 2.2,
                                    ),
                                  ),
                                  child: Builder(
                                    builder: (_) {
                                      final avatarImg = _resolveAvatarImage(
                                        profile.avatarUrl,
                                      );
                                      return CircleAvatar(
                                        radius: 38,
                                        backgroundColor: Colors.white
                                            .withValues(alpha: 0.22),
                                        backgroundImage: avatarImg,
                                        child: avatarImg == null
                                            ? Text(
                                                profile.initials,
                                                style: const TextStyle(
                                                  color: Colors.white,
                                                  fontSize: 25,
                                                  fontWeight: FontWeight.w900,
                                                ),
                                              )
                                            : null,
                                      );
                                    },
                                  ),
                                ),
                                Positioned(
                                  right: -2,
                                  bottom: -2,
                                  child: Container(
                                    width: 28,
                                    height: 28,
                                    decoration: BoxDecoration(
                                      color: Colors.white,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: AppColors.primary,
                                        width: 1.8,
                                      ),
                                      boxShadow: [
                                        BoxShadow(
                                          color: Colors.black.withValues(
                                            alpha: 0.2,
                                          ),
                                          blurRadius: 6,
                                          offset: const Offset(0, 2),
                                        ),
                                      ],
                                    ),
                                    child: const Icon(
                                      Icons.camera_alt_rounded,
                                      size: 15,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            profile.name,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.3,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            profile.email,
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.84),
                              fontSize: 13,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 6,
                            alignment: WrapAlignment.center,
                            children: [
                              _HeroPill(
                                icon: Icons.class_outlined,
                                label: 'Kelas ${profile.className}',
                              ),
                              _HeroPill(
                                icon: Icons.school_outlined,
                                label: 'TA ${profile.academicYear}',
                              ),
                              _HeroPill(
                                icon: isFaceEnrolled
                                    ? Icons.verified_rounded
                                    : Icons.face_unlock_outlined,
                                label: isFaceEnrolled
                                    ? 'Wajah Terdaftar'
                                    : 'Wajah Belum Daftar',
                                accentColor: isFaceEnrolled
                                    ? const Color(0xFF86EFAC)
                                    : const Color(0xFFFDE68A),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),

                    // Konten Kartu Profil & Pengaturan
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 18, 16, 32),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const SectionHeader(
                            title: 'Data Akademik',
                            subtitle: 'Dikelola resmi oleh Admin Sekolah',
                          ),
                          const SizedBox(height: 10),
                          SurfaceCard(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                _ProfileRow(
                                  icon: Icons.badge_outlined,
                                  label: 'NIS',
                                  value: profile.nis,
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.credit_card_outlined,
                                  label: 'NISN',
                                  value: profile.nisn.isEmpty
                                      ? '-'
                                      : profile.nisn,
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.meeting_room_outlined,
                                  label: 'Kelas & Ruang',
                                  value:
                                      '${profile.className}${profile.room.isNotEmpty ? ' • ${profile.room}' : ''}',
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.calendar_month_outlined,
                                  label: 'Tahun Ajaran',
                                  value: profile.academicYear,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 20),

                          // Data Kontak
                          Row(
                            children: [
                              const Expanded(
                                child: SectionHeader(
                                  title: 'Informasi Kontak & Wali',
                                ),
                              ),
                              TextButton.icon(
                                key: const Key('profile_edit_btn'),
                                onPressed: () => _showEditProfileDialog(
                                  context,
                                  ref,
                                  profile,
                                ),
                                icon: const Icon(Icons.edit_outlined, size: 17),
                                label: const Text(
                                  'Edit',
                                  style: TextStyle(fontWeight: FontWeight.w700),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          SurfaceCard(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                _ProfileRow(
                                  icon: Icons.phone_outlined,
                                  label: 'Nomor HP',
                                  value: profile.phone.isEmpty
                                      ? '-'
                                      : profile.phone,
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.home_outlined,
                                  label: 'Alamat',
                                  value: profile.address.isEmpty
                                      ? '-'
                                      : profile.address,
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.family_restroom_outlined,
                                  label: 'Orang Tua / Wali',
                                  value: profile.parentName.isEmpty
                                      ? '-'
                                      : profile.parentName,
                                ),
                                const Divider(height: 1, indent: 64),
                                _ProfileRow(
                                  icon: Icons.contact_phone_outlined,
                                  label: 'HP Orang Tua / Wali',
                                  value: profile.parentPhone.isEmpty
                                      ? '-'
                                      : profile.parentPhone,
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 20),

                          // Pengaturan Aplikasi & Keamanan
                          const SectionHeader(title: 'Pengaturan & Keamanan'),
                          const SizedBox(height: 10),
                          SurfaceCard(
                            padding: EdgeInsets.zero,
                            child: Column(
                              children: [
                                SwitchListTile(
                                  secondary: TintedIconBox(
                                    icon: themeMode == ThemeMode.dark
                                        ? Icons.dark_mode_rounded
                                        : Icons.light_mode_rounded,
                                    color: AppColors.primary,
                                    size: 38,
                                    iconSize: 19,
                                    borderRadius: 11,
                                  ),
                                  title: const Text(
                                    'Tema Gelap',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  subtitle: const Text(
                                    'Nyaman digunakan saat cahaya redup',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                  value: themeMode == ThemeMode.dark,
                                  onChanged: (val) => ref
                                      .read(themeModeProvider.notifier)
                                      .toggleDark(val),
                                ),
                                const Divider(height: 1, indent: 64),
                                ListTile(
                                  key: const Key('profile_face_enroll_tile'),
                                  leading: TintedIconBox(
                                    icon: Icons.face_retouching_natural_rounded,
                                    color: isFaceEnrolled
                                        ? AppColors.hadir
                                        : AppColors.terlambat,
                                    size: 38,
                                    iconSize: 19,
                                    borderRadius: 11,
                                  ),
                                  title: const Text(
                                    'Data Wajah Presensi',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  subtitle: Text(
                                    isFaceEnrolled
                                        ? 'Terdaftar • Ketuk untuk memperbarui'
                                        : 'Belum terdaftar • Ketuk untuk daftar',
                                    style: const TextStyle(fontSize: 12),
                                  ),
                                  trailing: const Icon(
                                    Icons.chevron_right_rounded,
                                  ),
                                  onTap: () async {
                                    final capture = await Navigator.of(
                                      context,
                                      rootNavigator: true,
                                    ).push<FaceCaptureResult>(
                                          MaterialPageRoute(
                                            fullscreenDialog: true,
                                            builder: (_) =>
                                                const FaceCameraScreen(
                                                  mode: FaceCameraMode.enroll,
                                                ),
                                          ),
                                        );
                                    if (capture == null || !context.mounted) {
                                      return;
                                    }
                                    try {
                                      await ref
                                          .read(profileProvider.notifier)
                                          .enrollFace(capture);
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                              const SnackBar(
                                                content: Text(
                                                  'Data wajah berhasil didaftarkan.',
                                                ),
                                              ),
                                            );
                                      }
                                    } catch (e) {
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(
                                          context,
                                        ).showSnackBar(
                                          SnackBar(content: Text(e.toString())),
                                        );
                                      }
                                    }
                                  },
                                ),
                                const Divider(height: 1, indent: 64),
                                ListTile(
                                  key: const Key(
                                    'profile_change_password_tile',
                                  ),
                                  leading: const TintedIconBox(
                                    icon: Icons.lock_reset_rounded,
                                    color: AppColors.primary,
                                    size: 38,
                                    iconSize: 19,
                                    borderRadius: 11,
                                  ),
                                  title: const Text(
                                    'Ubah Kata Sandi',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  subtitle: const Text(
                                    'Perbarui kata sandi akun SIPSI Student',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                  trailing: const Icon(
                                    Icons.chevron_right_rounded,
                                  ),
                                  onTap: () =>
                                      _showChangePasswordDialog(context, ref),
                                ),
                                const Divider(height: 1, indent: 64),
                                ListTile(
                                  leading: const TintedIconBox(
                                    icon: Icons.notifications_active_rounded,
                                    color: AppColors.hadir,
                                    size: 38,
                                    iconSize: 19,
                                    borderRadius: 11,
                                  ),
                                  title: const Text(
                                    'Notifikasi HP (Presensi & Tugas)',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  subtitle: const Text(
                                    'Ketuk untuk mengaktifkan & uji bunyi/banner HP',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                  trailing: const Icon(
                                    Icons.chevron_right_rounded,
                                  ),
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
                                      ScaffoldMessenger.of(context)
                                          .showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'Notifikasi uji dikirim! Cek bilah notifikasi di atas layar HP Anda.',
                                          ),
                                        ),
                                      );
                                    }
                                  },
                                ),
                                if (bioState.capability.isSupported) ...[
                                  const Divider(height: 1, indent: 64),
                                  if (bioState.capability.needsEnrollment)
                                    ListTile(
                                      key: const Key(
                                        'profile_biometric_enroll_tile',
                                      ),
                                      leading: TintedIconBox(
                                        icon: bioState.capability.modality ==
                                                BiometricModality.face
                                            ? Icons.face_rounded
                                            : Icons.fingerprint_rounded,
                                        color: AppColors.terlambat,
                                        size: 38,
                                        iconSize: 20,
                                        borderRadius: 11,
                                      ),
                                      title: Text(
                                        'Login Cepat ${bioState.capability.shortLabel}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      subtitle: Text(
                                        'Belum ada ${bioState.capability.shortLabel.toLowerCase()} terdaftar di HP • Ketuk untuk Atur',
                                        style: const TextStyle(fontSize: 12),
                                      ),
                                      trailing: const Icon(
                                        Icons.settings_outlined,
                                      ),
                                      onTap: () {
                                        ref
                                            .read(
                                              biometricQuickLoginProvider
                                                  .notifier,
                                            )
                                            .openSettings();
                                      },
                                    )
                                  else
                                    SwitchListTile.adaptive(
                                      key: const Key(
                                        'profile_biometric_switch_tile',
                                      ),
                                      secondary: TintedIconBox(
                                        icon: bioState.capability.modality ==
                                                BiometricModality.face
                                            ? Icons.face_rounded
                                            : Icons.fingerprint_rounded,
                                        color: AppColors.primary,
                                        size: 38,
                                        iconSize: 20,
                                        borderRadius: 11,
                                      ),
                                      title: Text(
                                        'Login Cepat ${bioState.capability.shortLabel}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      subtitle: Text(
                                        bioState.isEnabledForEmail(
                                          profile.email,
                                        )
                                            ? 'Aktif • Masuk tanpa ketik ulang kata sandi di HP ini'
                                            : 'Nonaktif • Aktifkan untuk masuk 1 sentuhan',
                                        style: const TextStyle(fontSize: 12),
                                      ),
                                      value: bioState.isEnabledForEmail(
                                        profile.email,
                                      ),
                                      onChanged: (enabled) async {
                                        HapticFeedback.selectionClick();
                                        if (enabled) {
                                          final res = await ref
                                              .read(
                                                biometricQuickLoginProvider
                                                    .notifier,
                                              )
                                              .enableForCurrentUser(
                                                email: profile.email,
                                                name: profile.name,
                                              );
                                          if (context.mounted) {
                                            ScaffoldMessenger.of(context)
                                                .showSnackBar(
                                              SnackBar(
                                                content: Text(res.message),
                                              ),
                                            );
                                          }
                                        } else {
                                          await ref
                                              .read(
                                                biometricQuickLoginProvider
                                                    .notifier,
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
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(height: 20),

                          // Tombol Logout modern (soft red surface)
                          OutlinedButton.icon(
                            key: const Key('profile_logout_btn'),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.alpa,
                              backgroundColor: AppColors.alpa.withValues(
                                alpha: isDark ? 0.14 : 0.06,
                              ),
                              side: BorderSide(
                                color: AppColors.alpa.withValues(alpha: 0.35),
                              ),
                              minimumSize: const Size.fromHeight(50),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(15),
                              ),
                            ),
                            onPressed: () => _confirmLogout(context, ref),
                            icon: const Icon(Icons.logout_rounded),
                            label: const Text(
                              'Keluar dari Akun',
                              style: TextStyle(fontWeight: FontWeight.w800),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _HeroPill extends StatelessWidget {
  const _HeroPill({
    required this.icon,
    required this.label,
    this.accentColor = Colors.white,
  });

  final IconData icon;
  final String label;
  final Color accentColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13.5, color: accentColor),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              color: accentColor,
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _ProfileRow extends StatelessWidget {
  const _ProfileRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return ListTile(
      leading: TintedIconBox(
        icon: icon,
        color: isDark ? AppColors.primaryLight : AppColors.primary,
        size: 36,
        iconSize: 18,
        borderRadius: 10,
      ),
      title: Text(
        label,
        style: TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w600,
          color: isDark
              ? AppColors.textSecondaryDark
              : AppColors.textSecondaryLight,
        ),
      ),
      subtitle: Text(
        value,
        style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w800),
      ),
    );
  }
}
