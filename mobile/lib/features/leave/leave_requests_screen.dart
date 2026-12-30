import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../core/utils/gallery_picker.dart';
import '../../models/leave_request_model.dart';
import '../../providers/leave_request_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';

class LeaveRequestsScreen extends ConsumerWidget {
  const LeaveRequestsScreen({super.key});

  Future<void> _openCreateSheet(BuildContext context, WidgetRef ref) async {
    HapticFeedback.lightImpact();
    final formKey = GlobalKey<FormState>();
    final reasonCtrl = TextEditingController();
    var selectedType = 'izin';
    var selectedDate = DateTime.now();
    PickedGalleryImage? pickedImage;
    var pickingPhoto = false;
    var submitting = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetCtx) {
        final isDark = Theme.of(sheetCtx).brightness == Brightness.dark;
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final isoDate = DateFormatter.toIsoDate(selectedDate);
            return Container(
              decoration: BoxDecoration(
                color: isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
                borderRadius:
                    const BorderRadius.vertical(top: Radius.circular(28)),
              ),
              padding: EdgeInsets.fromLTRB(
                20,
                14,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 24,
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
                          height: 4,
                          decoration: BoxDecoration(
                            color: isDark
                                ? AppColors.borderDark
                                : AppColors.borderLight,
                            borderRadius: BorderRadius.circular(99),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      const Text(
                        'Ajukan Izin / Sakit',
                        style: TextStyle(
                          fontSize: 19,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Permohonan langsung masuk ke Web Guru untuk ditinjau & disetujui.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: isDark
                              ? AppColors.textSecondaryDark
                              : AppColors.textSecondaryLight,
                        ),
                      ),
                      const SizedBox(height: 18),

                      // Pilih Jenis: Izin / Sakit
                      Row(
                        children: [
                          Expanded(
                            child: _TypeChoiceCard(
                              label: 'Izin',
                              subtitle: 'Keperluan keluarga / resmi',
                              icon: Icons.event_note_rounded,
                              color: AppColors.izin,
                              selected: selectedType == 'izin',
                              onTap: () {
                                HapticFeedback.selectionClick();
                                setModalState(() => selectedType = 'izin');
                              },
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: _TypeChoiceCard(
                              label: 'Sakit',
                              subtitle: 'Kurang sehat / surat dokter',
                              icon: Icons.medical_services_rounded,
                              color: AppColors.sakit,
                              selected: selectedType == 'sakit',
                              onTap: () {
                                HapticFeedback.selectionClick();
                                setModalState(() => selectedType = 'sakit');
                              },
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Pilih Tanggal
                      InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: submitting
                            ? null
                            : () async {
                                final now = DateTime.now();
                                final picked = await showDatePicker(
                                  context: ctx,
                                  initialDate: selectedDate,
                                  firstDate:
                                      now.subtract(const Duration(days: 7)),
                                  lastDate: now.add(const Duration(days: 30)),
                                  helpText: 'Pilih Tanggal Izin / Sakit',
                                );
                                if (picked != null) {
                                  setModalState(() => selectedDate = picked);
                                }
                              },
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 13,
                          ),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: isDark
                                  ? AppColors.borderDark
                                  : AppColors.borderLight,
                            ),
                          ),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.calendar_today_rounded,
                                size: 19,
                                color: AppColors.primary,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Tanggal Tidak Hadir',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: isDark
                                            ? AppColors.textSecondaryDark
                                            : AppColors.textSecondaryLight,
                                      ),
                                    ),
                                    Text(
                                      DateFormatter.formatIsoDateLong(isoDate),
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(
                                Icons.edit_calendar_rounded,
                                size: 18,
                                color: AppColors.primary,
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Alasan
                      TextFormField(
                        controller: reasonCtrl,
                        maxLines: 3,
                        enabled: !submitting,
                        decoration: const InputDecoration(
                          labelText: 'Alasan Izin / Sakit',
                          hintText:
                              'Contoh: Demam sejak semalam dan sedang beristirahat di rumah.',
                          alignLabelWithHint: true,
                        ),
                        validator: (v) {
                          final val = v?.trim() ?? '';
                          if (val.length < 5) {
                            return 'Tuliskan alasan minimal 5 karakter.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 12),

                      // Lampiran Foto Surat dari Galeri HP (Opsional)
                      Text(
                        'Foto Surat / Bukti dari Galeri (Opsional)',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: isDark
                              ? AppColors.textSecondaryDark
                              : AppColors.textSecondaryLight,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (pickedImage == null)
                        BouncyTap(
                          onTap: (submitting || pickingPhoto)
                              ? null
                              : () async {
                                  HapticFeedback.lightImpact();
                                  setModalState(() => pickingPhoto = true);
                                  final result =
                                      await GalleryPicker.pickImageFromGallery();
                                  if (!ctx.mounted) return;
                                  setModalState(() {
                                    pickingPhoto = false;
                                    if (result != null) {
                                      pickedImage = result;
                                    }
                                  });
                                },
                          child: Container(
                            key: const Key('leave_pick_gallery_btn'),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 16,
                            ),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? AppColors.surfaceElevatedDark
                                  : AppColors.primarySoft.withValues(alpha: 0.5),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: AppColors.primary.withValues(alpha: 0.32),
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: AppColors.primary
                                        .withValues(alpha: 0.14),
                                    borderRadius: BorderRadius.circular(13),
                                  ),
                                  child: pickingPhoto
                                      ? const Padding(
                                          padding: EdgeInsets.all(11),
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2.2,
                                            color: AppColors.primary,
                                          ),
                                        )
                                      : const Icon(
                                          Icons.photo_library_rounded,
                                          color: AppColors.primary,
                                          size: 22,
                                        ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        pickingPhoto
                                            ? 'Membuka Galeri HP...'
                                            : 'Pilih Foto Surat dari Galeri',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 13.5,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Pilih foto surat izin atau surat keterangan dokter langsung dari galeri HP Anda',
                                        style: TextStyle(
                                          fontSize: 11.5,
                                          color: isDark
                                              ? AppColors.textSecondaryDark
                                              : AppColors.textSecondaryLight,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const Icon(
                                  Icons.chevron_right_rounded,
                                  color: AppColors.primary,
                                ),
                              ],
                            ),
                          ),
                        )
                      else
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: isDark
                                ? AppColors.surfaceElevatedDark
                                : AppColors.surfaceMutedLight,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: AppColors.hadir.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Column(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(12),
                                child: Image.memory(
                                  pickedImage!.bytes,
                                  height: 165,
                                  width: double.infinity,
                                  fit: BoxFit.cover,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  const Icon(
                                    Icons.check_circle_rounded,
                                    color: AppColors.hadir,
                                    size: 18,
                                  ),
                                  const SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      '${pickedImage!.fileName} • ${pickedImage!.readableSize}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: submitting
                                        ? null
                                        : () async {
                                            final next = await GalleryPicker
                                                .pickImageFromGallery();
                                            if (ctx.mounted && next != null) {
                                              setModalState(
                                                () => pickedImage = next,
                                              );
                                            }
                                          },
                                    child: const Text('Ganti'),
                                  ),
                                  TextButton(
                                    onPressed: submitting
                                        ? null
                                        : () => setModalState(
                                              () => pickedImage = null,
                                            ),
                                    style: TextButton.styleFrom(
                                      foregroundColor: AppColors.alpa,
                                    ),
                                    child: const Text('Hapus'),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      const SizedBox(height: 20),

                      PrimaryGradientButton(
                        height: 50,
                        loading: submitting,
                        icon: Icons.send_rounded,
                        label: 'Kirim Pengajuan ke Guru',
                        onPressed: submitting
                            ? null
                            : () async {
                                if (!(formKey.currentState?.validate() ??
                                    false)) {
                                  return;
                                }
                                setModalState(() => submitting = true);
                                try {
                                  await ref
                                      .read(leaveRequestsProvider.notifier)
                                      .submitLeave(
                                        type: selectedType,
                                        date: isoDate,
                                        reason: reasonCtrl.text.trim(),
                                        attachmentUrl:
                                            pickedImage?.dataUrl ?? '',
                                      );
                                  if (ctx.mounted) {
                                    Navigator.of(ctx).pop();
                                  }
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Pengajuan berhasil dikirim! Menunggu persetujuan guru.',
                                        ),
                                      ),
                                    );
                                  }
                                } catch (e) {
                                  setModalState(() => submitting = false);
                                  if (context.mounted) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(
                                        content: Text(
                                          e is ApiException
                                              ? e.message
                                              : 'Gagal mengirim pengajuan.',
                                        ),
                                      ),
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
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncItems = ref.watch(leaveRequestsProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        floatingActionButton: FloatingActionButton.extended(
          key: const Key('leave_create_fab'),
          onPressed: () => _openCreateSheet(context, ref),
          backgroundColor: AppColors.primary,
          foregroundColor: Colors.white,
          icon: const Icon(Icons.add_rounded),
          label: const Text(
            'Ajukan Izin/Sakit',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
        body: Column(
          children: [
            GradientHeroHeader(
              bottomRadius: 26,
              padding: const EdgeInsets.fromLTRB(12, 10, 16, 18),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.of(context).maybePop(),
                    icon: const Icon(
                      Icons.arrow_back_ios_new_rounded,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Pengajuan Izin & Sakit',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                          ),
                        ),
                        SizedBox(height: 2),
                        Text(
                          'Kirim permohonan izin/sakit langsung ke guru kelas',
                          style: TextStyle(
                            color: Color(0xD9FFFFFF),
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  HeroIconButton(
                    tooltip: 'Segarkan daftar',
                    icon: Icons.refresh_rounded,
                    onPressed: () =>
                        ref.read(leaveRequestsProvider.notifier).refresh(),
                  ),
                ],
              ),
            ),
            Expanded(
              child: asyncItems.when(
                loading: () => const ListLoadingSkeleton(itemCount: 4),
                error: (err, _) => ErrorStateCard(
                  isOffline: err is ApiException && err.isOffline,
                  message: err.toString(),
                  onRetry: () =>
                      ref.read(leaveRequestsProvider.notifier).refresh(),
                ),
                data: (items) {
                  final pendingCount = items.where((e) => e.isPending).length;
                  final approvedCount = items.where((e) => e.isApproved).length;
                  final rejectedCount = items.where((e) => e.isRejected).length;

                  return RefreshIndicator(
                    color: AppColors.primary,
                    onRefresh: () =>
                        ref.read(leaveRequestsProvider.notifier).refresh(),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
                      children: [
                        // Ringkasan 3 Status
                        Row(
                          children: [
                            Expanded(
                              child: _MiniStatChip(
                                label: 'Menunggu',
                                count: pendingCount,
                                color: AppColors.terlambat,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: _MiniStatChip(
                                label: 'Disetujui',
                                count: approvedCount,
                                color: AppColors.hadir,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: _MiniStatChip(
                                label: 'Ditolak',
                                count: rejectedCount,
                                color: AppColors.alpa,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),

                        if (items.isEmpty)
                          EmptyStateCard(
                            icon: Icons.event_available_rounded,
                            title: 'Belum Ada Pengajuan',
                            message:
                                'Jika Anda berhalangan hadir karena izin atau sakit, tekan tombol di bawah untuk mengirim permohonan ke guru.',
                            actionLabel: 'Ajukan Izin / Sakit',
                            onAction: () => _openCreateSheet(context, ref),
                          )
                        else
                          ...items.map(
                            (item) => Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: _LeaveRequestCard(
                                item: item,
                                secondaryText: secondaryText,
                              ),
                            ),
                          ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TypeChoiceCard extends StatelessWidget {
  const _TypeChoiceCard({
    required this.label,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String subtitle;
  final IconData icon;
  final Color color;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return BouncyTap(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 240),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: selected
              ? color.withValues(alpha: isDark ? 0.24 : 0.12)
              : (isDark ? AppColors.surfaceElevatedDark : AppColors.surfaceMutedLight),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: selected
                ? color
                : (isDark ? AppColors.borderDark : AppColors.borderLight),
            width: selected ? 1.8 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, color: color, size: 22),
            const SizedBox(height: 8),
            Text(
              label,
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 14,
                color: selected ? color : null,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              subtitle,
              maxLines: 2,
              style: TextStyle(
                fontSize: 11,
                color: isDark
                    ? AppColors.textSecondaryDark
                    : AppColors.textSecondaryLight,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MiniStatChip extends StatelessWidget {
  const _MiniStatChip({
    required this.label,
    required this.count,
    required this.color,
  });

  final String label;
  final int count;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return SurfaceCard(
      borderRadius: 16,
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 10),
      child: Column(
        children: [
          Text(
            '$count',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w900,
              color: color,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700),
          ),
        ],
      ),
    );
  }
}

class _LeaveRequestCard extends StatelessWidget {
  const _LeaveRequestCard({
    required this.item,
    required this.secondaryText,
  });

  final StudentLeaveRequest item;
  final Color secondaryText;

  @override
  Widget build(BuildContext context) {
    final typeColor = item.isSick ? AppColors.sakit : AppColors.izin;
    final (statusLabel, statusColor) = switch (item.status) {
      'disetujui' => ('Disetujui', AppColors.hadir),
      'ditolak' => ('Ditolak', AppColors.alpa),
      _ => ('Menunggu', AppColors.terlambat),
    };

    return SurfaceCard(
      borderRadius: 20,
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              TintedIconBox(
                icon: item.isSick
                    ? Icons.medical_services_rounded
                    : Icons.event_note_rounded,
                color: typeColor,
                size: 38,
                iconSize: 19,
                borderRadius: 11,
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.isSick ? 'Pengajuan Sakit' : 'Pengajuan Izin',
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 14.5,
                      ),
                    ),
                    Text(
                      DateFormatter.formatIsoDateLong(item.date),
                      style: TextStyle(
                        fontSize: 12,
                        color: secondaryText,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: statusColor.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(99),
                ),
                child: Text(
                  statusLabel,
                  style: TextStyle(
                    color: statusColor,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 11),
          Text(
            item.reason,
            style: const TextStyle(fontSize: 13, height: 1.42),
          ),
          if (GalleryPicker.decodeDataUrlBytes(item.attachmentUrl)
              case final Uint8List photoBytes) ...[
            const SizedBox(height: 10),
            GestureDetector(
              onTap: () {
                showDialog<void>(
                  context: context,
                  builder: (dialogCtx) => Dialog(
                    backgroundColor: Colors.black,
                    insetPadding: const EdgeInsets.all(16),
                    child: Stack(
                      children: [
                        InteractiveViewer(
                          minScale: 0.8,
                          maxScale: 4.0,
                          child: Image.memory(photoBytes, fit: BoxFit.contain),
                        ),
                        Positioned(
                          top: 8,
                          right: 8,
                          child: IconButton(
                            style: IconButton.styleFrom(
                              backgroundColor:
                                  Colors.black.withValues(alpha: 0.55),
                              foregroundColor: Colors.white,
                            ),
                            onPressed: () => Navigator.of(dialogCtx).pop(),
                            icon: const Icon(Icons.close_rounded),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Stack(
                  alignment: Alignment.bottomLeft,
                  children: [
                    Image.memory(
                      photoBytes,
                      height: 120,
                      width: double.infinity,
                      fit: BoxFit.cover,
                    ),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      color: Colors.black.withValues(alpha: 0.45),
                      child: const Row(
                        children: [
                          Icon(
                            Icons.photo_rounded,
                            color: Colors.white,
                            size: 15,
                          ),
                          SizedBox(width: 6),
                          Text(
                            'Foto surat terlampir • Ketuk untuk perbesar',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          if (item.reviewedByName != null) ...[
            const SizedBox(height: 10),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: statusColor.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: statusColor.withValues(alpha: 0.22),
                ),
              ),
              child: Text(
                'Ditinjau oleh ${item.reviewedByName}${item.reviewNotes.isNotEmpty ? ' • "${item.reviewNotes}"' : ''}',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: statusColor,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
