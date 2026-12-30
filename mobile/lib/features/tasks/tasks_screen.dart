import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../core/utils/gallery_picker.dart';
import '../../models/task_model.dart';
import '../../providers/task_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';

class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});

  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  String _filter = 'ALL'; // ALL | belum_dikumpulkan | dikumpulkan | dinilai

  void _openTaskSheet(StudentTaskItem task) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) => _TaskSubmissionSheet(
        task: task,
        onSubmit: (answerText, attachmentUrl, notes) async {
          await ref
              .read(tasksProvider.notifier)
              .submitTask(
                taskId: task.id,
                answerText: answerText,
                attachmentUrl: attachmentUrl,
                notes: notes,
              );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tasksAsync = ref.watch(tasksProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final secondaryText = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Column(
          children: [
            GradientHeroHeader(
              bottomRadius: 26,
              padding: const EdgeInsets.fromLTRB(12, 10, 16, 18),
              child: Row(
                children: [
                  IconButton(
                    color: Colors.white,
                    icon: const Icon(Icons.arrow_back_rounded),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Pengumpulan Tugas',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Kumpulkan jawaban & lihat hasil koreksi AI Guru',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.85),
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  HeroIconButton(
                    tooltip: 'Segarkan tugas',
                    icon: Icons.refresh_rounded,
                    onPressed: () => ref.read(tasksProvider.notifier).refresh(),
                  ),
                ],
              ),
            ),

            // Filter Status Tugas dengan jumlah live per status
            Builder(
              builder: (context) {
                final list =
                    tasksAsync.asData?.value ?? const <StudentTaskItem>[];
                final belumCount = list
                    .where((t) => t.submissionStatus == 'belum_dikumpulkan')
                    .length;
                final tungguCount = list
                    .where((t) => t.submissionStatus == 'dikumpulkan')
                    .length;
                final dinilaiCount = list
                    .where((t) => t.submissionStatus == 'dinilai')
                    .length;
                return SizedBox(
                  height: 54,
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                    scrollDirection: Axis.horizontal,
                    children: [
                      SleekFilterChip(
                        label: 'Semua',
                        count: list.isNotEmpty ? list.length : null,
                        selected: _filter == 'ALL',
                        onTap: () => setState(() => _filter = 'ALL'),
                      ),
                      const SizedBox(width: 8),
                      SleekFilterChip(
                        label: 'Belum Kumpul',
                        dotColor: AppColors.terlambat,
                        count: belumCount > 0 ? belumCount : null,
                        selected: _filter == 'belum_dikumpulkan',
                        onTap: () =>
                            setState(() => _filter = 'belum_dikumpulkan'),
                      ),
                      const SizedBox(width: 8),
                      SleekFilterChip(
                        label: 'Menunggu Share',
                        dotColor: AppColors.primary,
                        count: tungguCount > 0 ? tungguCount : null,
                        selected: _filter == 'dikumpulkan',
                        onTap: () => setState(() => _filter = 'dikumpulkan'),
                      ),
                      const SizedBox(width: 8),
                      SleekFilterChip(
                        label: 'Nilai Dibagikan',
                        dotColor: AppColors.hadir,
                        count: dinilaiCount > 0 ? dinilaiCount : null,
                        selected: _filter == 'dinilai',
                        onTap: () => setState(() => _filter = 'dinilai'),
                      ),
                    ],
                  ),
                );
              },
            ),

            Expanded(
              child: tasksAsync.when(
                loading: () => const ListLoadingSkeleton(itemCount: 4),
                error: (err, _) => ErrorStateCard(
                  isOffline: err is ApiException && err.isOffline,
                  message: err.toString(),
                  onRetry: () => ref.read(tasksProvider.notifier).refresh(),
                ),
                data: (tasks) {
                  final filtered = tasks.where((t) {
                    if (_filter == 'ALL') return true;
                    return t.submissionStatus == _filter;
                  }).toList();

                  if (filtered.isEmpty) {
                    return EmptyStateCard(
                      icon: Icons.assignment_turned_in_outlined,
                      title: tasks.isEmpty
                          ? 'Belum Ada Tugas'
                          : 'Tidak Ada Tugas pada Filter Ini',
                      message: tasks.isEmpty
                          ? 'Guru mata pelajaran Anda belum memberikan tugas baru. Tarik ke bawah untuk memeriksa kembali.'
                          : 'Pilih filter status lainnya untuk melihat semua tugas kelas Anda.',
                      actionLabel: tasks.isEmpty
                          ? 'Periksa Lagi'
                          : 'Tampilkan Semua',
                      onAction: tasks.isEmpty
                          ? () => ref.read(tasksProvider.notifier).refresh()
                          : () => setState(() => _filter = 'ALL'),
                    );
                  }

                  return RefreshIndicator(
                    color: AppColors.primary,
                    onRefresh: () => ref.read(tasksProvider.notifier).refresh(),
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
                      itemCount: filtered.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        final task = filtered[index];
                        return _TaskCard(
                          task: task,
                          secondaryText: secondaryText,
                          onTap: () => _openTaskSheet(task),
                        );
                      },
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

class _TaskCard extends StatelessWidget {
  const _TaskCard({
    required this.task,
    required this.secondaryText,
    required this.onTap,
  });

  final StudentTaskItem task;
  final Color secondaryText;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final Color accentColor;
    final String statusLabel;
    if (task.isGraded) {
      accentColor = AppColors.hadir;
      statusLabel =
          'Nilai: ${task.mySubmission?.finalScore ?? 0}/${task.maxScore}';
    } else if (task.isSubmitted) {
      accentColor = AppColors.primary;
      statusLabel = 'Menunggu Share Guru';
    } else {
      accentColor = AppColors.terlambat;
      statusLabel = 'Belum Dikumpulkan';
    }

    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(16),
      borderColor: task.isGraded
          ? AppColors.hadir.withValues(alpha: 0.35)
          : (!task.isSubmitted
                ? AppColors.terlambat.withValues(alpha: 0.35)
                : null),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: isDark
                      ? AppColors.surfaceElevatedDark
                      : AppColors.primarySoft,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  task.subjectName,
                  style: TextStyle(
                    color: isDark ? AppColors.primaryLight : AppColors.primary,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4.5,
                ),
                decoration: BoxDecoration(
                  color: accentColor.withValues(alpha: isDark ? 0.22 : 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  statusLabel,
                  style: TextStyle(
                    color: accentColor,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            task.title,
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w800,
              fontSize: 16,
              letterSpacing: -0.2,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            task.description,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.bodySmall?.copyWith(
              color: secondaryText,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(
                Icons.person_outline_rounded,
                size: 15,
                color: secondaryText,
              ),
              const SizedBox(width: 5),
              Expanded(
                child: Text(
                  task.teacherName,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: secondaryText,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              Icon(Icons.schedule_rounded, size: 14.5, color: secondaryText),
              const SizedBox(width: 4),
              Text(
                DateFormatter.formatTimestampFull(task.dueDate),
                style: theme.textTheme.labelSmall?.copyWith(
                  color: secondaryText,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  task.isGraded
                      ? 'Ketuk untuk melihat nilai & umpan balik AI'
                      : (task.isSubmitted
                            ? 'Ketuk untuk melihat atau mengubah jawaban'
                            : 'Ketuk untuk mengerjakan & kumpulkan tugas'),
                  style: TextStyle(
                    color: isDark ? AppColors.primaryLight : AppColors.primary,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Icon(
                Icons.arrow_forward_rounded,
                size: 16,
                color: isDark ? AppColors.primaryLight : AppColors.primary,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TaskSubmissionSheet extends StatefulWidget {
  const _TaskSubmissionSheet({required this.task, required this.onSubmit});

  final StudentTaskItem task;
  final Future<void> Function(
    String answerText,
    String attachmentUrl,
    String notes,
  )
  onSubmit;

  @override
  State<_TaskSubmissionSheet> createState() => _TaskSubmissionSheetState();
}

class _TaskSubmissionSheetState extends State<_TaskSubmissionSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _answerCtrl;
  late final TextEditingController _notesCtrl;
  String _attachmentDataUrl = '';
  Uint8List? _attachmentBytes;
  String _attachmentLabel = '';
  bool _pickingPhoto = false;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _answerCtrl = TextEditingController(
      text: widget.task.mySubmission?.answerText ?? '',
    );
    _notesCtrl = TextEditingController(
      text: widget.task.mySubmission?.notes ?? '',
    );
    final existingAttach = widget.task.mySubmission?.attachmentUrl ?? '';
    if (existingAttach.isNotEmpty) {
      _attachmentDataUrl = existingAttach;
      _attachmentBytes = GalleryPicker.decodeDataUrlBytes(existingAttach);
      _attachmentLabel = _attachmentBytes != null
          ? 'Foto tugas tersimpan'
          : 'Lampiran sebelumnya';
    }
  }

  @override
  void dispose() {
    _answerCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickPhotoFromGallery() async {
    if (_submitting || _pickingPhoto) return;
    HapticFeedback.lightImpact();
    setState(() => _pickingPhoto = true);
    final picked = await GalleryPicker.pickImageFromGallery();
    if (!mounted) return;
    setState(() {
      _pickingPhoto = false;
      if (picked != null) {
        _attachmentDataUrl = picked.dataUrl;
        _attachmentBytes = picked.bytes;
        _attachmentLabel = '${picked.fileName} • ${picked.readableSize}';
      }
    });
  }

  Future<void> _handleSubmit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() => _submitting = true);
    try {
      await widget.onSubmit(
        _answerCtrl.text.trim(),
        _attachmentDataUrl.trim(),
        _notesCtrl.text.trim(),
      );
      if (!mounted) return;
      Navigator.of(context).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Tugas terkumpul & otomatis diproses AI! Nilai akan tampil setelah di-Share oleh Guru.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(e.toString())));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;
    final sub = widget.task.mySubmission;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        12,
        20,
        MediaQuery.of(context).viewInsets.bottom + 24,
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.of(context).size.height * 0.86,
        ),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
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
                widget.task.subjectName,
                style: TextStyle(
                  color: isDark ? AppColors.primaryLight : AppColors.primary,
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                widget.task.title,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                  fontSize: 18.5,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                '${widget.task.teacherName} • Tenggat ${DateFormatter.formatTimestampFull(widget.task.dueDate)} WIB',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: secondaryText,
                ),
              ),
              const SizedBox(height: 14),

              // Box Soal / Instruksi
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: isDark
                      ? AppColors.surfaceElevatedDark
                      : AppColors.surfaceMutedLight,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: isDark
                        ? AppColors.borderDark
                        : AppColors.borderLight,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Instruksi / Soal Tugas',
                      style: theme.textTheme.labelMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                        color: secondaryText,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      widget.task.description,
                      style: theme.textTheme.bodyMedium?.copyWith(height: 1.5),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Jika Sudah Dinilai: Tampilkan Kartu Nilai & Umpan Balik AI
              if (widget.task.isGraded && sub != null) ...[
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    gradient: AppColors.emeraldGradient,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 64,
                        height: 64,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.20),
                          shape: BoxShape.circle,
                        ),
                        child: Center(
                          child: Text(
                            '${sub.finalScore ?? 0}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 24,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Nilai Akhir (Maks. ${widget.task.maxScore})',
                              style: TextStyle(
                                color: Colors.white.withValues(alpha: 0.9),
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              sub.aiSummary != null
                                  ? 'Predikat ${sub.aiSummary!.gradeLetter} • Dikoreksi Guru & AI'
                                  : 'Sudah Dinilai Guru',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 15,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (sub.teacherFeedback.isNotEmpty)
                  SurfaceCard(
                    padding: const EdgeInsets.all(14),
                    showShadow: false,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Catatan & Umpan Balik Guru',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 13,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          sub.teacherFeedback,
                          style: TextStyle(
                            color: secondaryText,
                            fontSize: 13,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                  ),
                if (sub.aiSummary != null) ...[
                  const SizedBox(height: 10),
                  SurfaceCard(
                    padding: const EdgeInsets.all(14),
                    showShadow: false,
                    borderColor: AppColors.primary.withValues(alpha: 0.3),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Row(
                          children: [
                            Icon(
                              Icons.auto_awesome_rounded,
                              size: 16,
                              color: AppColors.primary,
                            ),
                            SizedBox(width: 6),
                            Text(
                              'Ringkasan Analisis AI',
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13,
                              ),
                            ),
                          ],
                        ),
                        if (sub.aiSummary!.strengths.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          const Text(
                            'Kelebihan:',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                              color: AppColors.hadir,
                            ),
                          ),
                          ...sub.aiSummary!.strengths.map(
                            (s) => Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Text(
                                '• $s',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  height: 1.35,
                                ),
                              ),
                            ),
                          ),
                        ],
                        if (sub.aiSummary!.improvements.isNotEmpty) ...[
                          const SizedBox(height: 8),
                          const Text(
                            'Saran Perbaikan:',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                              color: AppColors.terlambat,
                            ),
                          ),
                          ...sub.aiSummary!.improvements.map(
                            (s) => Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Text(
                                '• $s',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  height: 1.35,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                OutlinedButton(
                  onPressed: () => Navigator.of(context).pop(),
                  child: const Text('Tutup'),
                ),
              ] else ...[
                // Info status menunggu konfirmasi & share dari guru bila sudah submit
                if (widget.task.isSubmitted) ...[
                  Container(
                    padding: const EdgeInsets.all(13),
                    decoration: BoxDecoration(
                      color: AppColors.primary.withValues(
                        alpha: isDark ? 0.22 : 0.09,
                      ),
                      borderRadius: BorderRadius.circular(15),
                      border: Border.all(
                        color: AppColors.primary.withValues(alpha: 0.30),
                      ),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.hourglass_top_rounded,
                          size: 19,
                          color: isDark
                              ? AppColors.primaryLight
                              : AppColors.primary,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Jawaban Anda sudah terkumpul dan diproses koreksi AI. Nilai & catatan akan tampil di sini setelah dikonfirmasi dan di-Share oleh Guru.',
                            style: TextStyle(
                              fontSize: 12.2,
                              height: 1.4,
                              fontWeight: FontWeight.w600,
                              color: isDark
                                  ? Colors.white
                                  : AppColors.textPrimaryLight,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                ],
                // Form Pengumpulan Tugas Siswa
                Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Jawaban Tugas Anda',
                        style: theme.textTheme.labelLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 8),
                      TextFormField(
                        controller: _answerCtrl,
                        maxLines: 5,
                        enabled:
                            !_submitting && widget.task.isOpenForSubmission,
                        decoration: const InputDecoration(
                          hintText: 'Tulis jawaban lengkap, langkah penyelesaian, atau kesimpulan Anda di sini...',
                        ),
                        validator: (val) {
                          final a = (val ?? '').trim();
                          if (a.length < 3 && _attachmentDataUrl.length < 5) {
                            return 'Isi jawaban teks atau pilih foto tugas dari galeri.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),
                      Text(
                        'Foto Lembar Tugas dari Galeri (Opsional)',
                        style: theme.textTheme.labelMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          color: secondaryText,
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (_attachmentBytes != null)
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
                                  _attachmentBytes!,
                                  height: 160,
                                  width: double.infinity,
                                  fit: BoxFit.cover,
                                ),
                              ),
                              const SizedBox(height: 8),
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
                                      _attachmentLabel,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  if (widget.task.isOpenForSubmission) ...[
                                    TextButton(
                                      onPressed: _submitting
                                          ? null
                                          : _pickPhotoFromGallery,
                                      child: const Text('Ganti'),
                                    ),
                                    TextButton(
                                      onPressed: _submitting
                                          ? null
                                          : () => setState(() {
                                                _attachmentDataUrl = '';
                                                _attachmentBytes = null;
                                                _attachmentLabel = '';
                                              }),
                                      style: TextButton.styleFrom(
                                        foregroundColor: AppColors.alpa,
                                      ),
                                      child: const Text('Hapus'),
                                    ),
                                  ],
                                ],
                              ),
                            ],
                          ),
                        )
                      else
                        BouncyTap(
                          onTap: (!widget.task.isOpenForSubmission ||
                                  _submitting ||
                                  _pickingPhoto)
                              ? null
                              : _pickPhotoFromGallery,
                          child: Container(
                            key: const Key('task_pick_gallery_btn'),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 14,
                            ),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? AppColors.surfaceElevatedDark
                                  : AppColors.primarySoft
                                      .withValues(alpha: 0.5),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: AppColors.primary.withValues(alpha: 0.3),
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 42,
                                  height: 42,
                                  decoration: BoxDecoration(
                                    color: AppColors.primary
                                        .withValues(alpha: 0.14),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: _pickingPhoto
                                      ? const Padding(
                                          padding: EdgeInsets.all(10),
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2.2,
                                            color: AppColors.primary,
                                          ),
                                        )
                                      : const Icon(
                                          Icons.photo_library_rounded,
                                          color: AppColors.primary,
                                          size: 21,
                                        ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        _pickingPhoto
                                            ? 'Membuka Galeri HP...'
                                            : 'Pilih Foto Tugas dari Galeri',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 13.5,
                                        ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        'Lampirkan foto buku tugas / lembar jawaban dari galeri HP Anda',
                                        style: TextStyle(
                                          fontSize: 11.5,
                                          color: secondaryText,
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
                        ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _notesCtrl,
                        enabled:
                            !_submitting && widget.task.isOpenForSubmission,
                        decoration: const InputDecoration(
                          labelText: 'Catatan untuk Guru (Opsional)',
                          prefixIcon: Icon(Icons.note_alt_outlined),
                        ),
                      ),
                      const SizedBox(height: 18),
                      if (widget.task.isOpenForSubmission)
                        PrimaryGradientButton(
                          onPressed: _submitting ? null : _handleSubmit,
                          loading: _submitting,
                          icon: Icons.send_rounded,
                          label: widget.task.isSubmitted
                              ? 'Perbarui Pengumpulan Tugas'
                              : 'Kumpulkan Tugas Sekarang',
                        )
                      else
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.alpa.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: const Text(
                            'Pengumpulan untuk tugas ini sudah ditutup oleh guru.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: AppColors.alpa,
                              fontWeight: FontWeight.w700,
                              fontSize: 13,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
