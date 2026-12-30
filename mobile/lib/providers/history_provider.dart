import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_exception.dart';
import '../models/attendance_models.dart';
import 'auth_provider.dart';
import 'core_providers.dart';

class HistoryFilter {
  const HistoryFilter({
    this.period = 'all',
    this.status = 'ALL',
    this.startDate,
    this.endDate,
  });

  final String period; // all | harian | mingguan | bulanan | kustom
  final String status; // ALL | hadir | terlambat | izin | sakit | tidak_hadir
  final String? startDate;
  final String? endDate;

  HistoryFilter copyWith({
    String? period,
    String? status,
    String? startDate,
    String? endDate,
    bool clearDates = false,
  }) {
    return HistoryFilter(
      period: period ?? this.period,
      status: status ?? this.status,
      startDate: clearDates ? null : (startDate ?? this.startDate),
      endDate: clearDates ? null : (endDate ?? this.endDate),
    );
  }
}

class HistoryState {
  const HistoryState({
    this.items = const [],
    this.meta = const PaginationMeta(page: 1, limit: 15, total: 0, totalPages: 1),
    this.filter = const HistoryFilter(),
    this.isLoading = true,
    this.isLoadingMore = false,
    this.isFromCache = false,
    this.errorMessage,
  });

  final List<AttendanceHistoryItem> items;
  final PaginationMeta meta;
  final HistoryFilter filter;
  final bool isLoading;
  final bool isLoadingMore;
  final bool isFromCache;
  final String? errorMessage;

  HistoryState copyWith({
    List<AttendanceHistoryItem>? items,
    PaginationMeta? meta,
    HistoryFilter? filter,
    bool? isLoading,
    bool? isLoadingMore,
    bool? isFromCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return HistoryState(
      items: items ?? this.items,
      meta: meta ?? this.meta,
      filter: filter ?? this.filter,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      isFromCache: isFromCache ?? this.isFromCache,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class HistoryNotifier extends Notifier<HistoryState> {
  static const int _pageSize = 15;

  @override
  HistoryState build() {
    Future.microtask(() {
      if (ref.mounted) refresh();
    });
    return const HistoryState(isLoading: true);
  }

  Future<void> setPeriod(String period) async {
    final nextFilter = period == 'kustom'
        ? state.filter.copyWith(period: period)
        : state.filter.copyWith(period: period, clearDates: true);
    state = state.copyWith(filter: nextFilter);
    await refresh();
  }

  Future<void> setStatus(String status) async {
    state = state.copyWith(filter: state.filter.copyWith(status: status));
    await refresh();
  }

  Future<void> setCustomDateRange(String startDate, String endDate) async {
    state = state.copyWith(
      filter: state.filter.copyWith(
        period: 'kustom',
        startDate: startDate,
        endDate: endDate,
      ),
    );
    await refresh();
  }

  Future<void> refresh() async {
    if (!ref.mounted) return;
    state = state.copyWith(
      isLoading: true,
      isFromCache: false,
      clearError: true,
    );

    final studentId = ref.read(authProvider).user?.studentId ?? '';
    final cache = ref.read(localCacheProvider);
    final filter = state.filter;

    try {
      final page = await ref.read(siswaServiceProvider).getAttendanceHistory(
            page: 1,
            limit: _pageSize,
            period: filter.period,
            status: filter.status,
            startDate: filter.startDate,
            endDate: filter.endDate,
          );
      if (!ref.mounted) return;

      if (filter.period == 'all' &&
          filter.status == 'ALL' &&
          studentId.isNotEmpty) {
        await cache.saveHistory(
          studentId,
          page.items.map((e) => e.toJson()).toList(),
        );
      }
      if (!ref.mounted) return;

      state = state.copyWith(
        items: page.items,
        meta: page.meta,
        isLoading: false,
        isFromCache: false,
        clearError: true,
      );
    } on ApiException catch (e) {
      if (!ref.mounted) return;
      if (e.isOffline && studentId.isNotEmpty) {
        final cached = await cache.readHistory(studentId);
        if (!ref.mounted) return;
        if (cached != null) {
          final parsed = cached.map(AttendanceHistoryItem.fromJson).toList();
          state = state.copyWith(
            items: parsed,
            meta: PaginationMeta(
              page: 1,
              limit: parsed.length,
              total: parsed.length,
              totalPages: 1,
            ),
            isLoading: false,
            isFromCache: true,
            errorMessage:
                'Sedang offline. Menampilkan riwayat presensi tersimpan terakhir.',
          );
          return;
        }
      }
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Gagal memuat riwayat presensi.',
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.meta.hasMore) return;
    state = state.copyWith(isLoadingMore: true);
    final filter = state.filter;

    try {
      final nextPage = await ref.read(siswaServiceProvider).getAttendanceHistory(
            page: state.meta.page + 1,
            limit: _pageSize,
            period: filter.period,
            status: filter.status,
            startDate: filter.startDate,
            endDate: filter.endDate,
          );

      state = state.copyWith(
        items: [...state.items, ...nextPage.items],
        meta: nextPage.meta,
        isLoadingMore: false,
      );
    } catch (_) {
      state = state.copyWith(isLoadingMore: false);
    }
  }
}

final historyProvider =
    NotifierProvider<HistoryNotifier, HistoryState>(HistoryNotifier.new);
