/// Utility pemformatan tanggal, waktu, dan sapaan lokal Indonesia.
class DateFormatter {
  const DateFormatter._();

  static const List<String> _monthsFull = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];

  static const List<String> _monthsShort = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];

  static const List<String> _daysFull = [
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
    'Minggu',
  ];

  static String greeting([DateTime? now]) {
    final hour = (now ?? DateTime.now()).hour;
    if (hour >= 4 && hour < 11) return 'Selamat Pagi';
    if (hour >= 11 && hour < 15) return 'Selamat Siang';
    if (hour >= 15 && hour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }

  /// Format `YYYY-MM-DD` menjadi `29 Nov 2026`.
  static String formatIsoDateShort(String isoDate) {
    final parts = isoDate.split('-');
    if (parts.length != 3) return isoDate;
    final y = int.tryParse(parts[0]);
    final m = int.tryParse(parts[1]);
    final d = int.tryParse(parts[2]);
    if (y == null || m == null || d == null || m < 1 || m > 12) return isoDate;
    return '$d ${_monthsShort[m - 1]} $y';
  }

  /// Format `YYYY-MM-DD` menjadi `Sabtu, 29 November 2026`.
  static String formatIsoDateLong(String isoDate) {
    final parsed = DateTime.tryParse(isoDate);
    if (parsed == null) return isoDate;
    final dayName = _daysFull[parsed.weekday - 1];
    final monthName = _monthsFull[parsed.month - 1];
    return '$dayName, ${parsed.day} $monthName ${parsed.year}';
  }

  /// Format ISO timestamp menjadi `HH:mm WIB` (waktu lokal perangkat).
  static String formatTimestampTime(String? isoTimestamp) {
    if (isoTimestamp == null || isoTimestamp.isEmpty) return '-';
    final parsed = DateTime.tryParse(isoTimestamp)?.toLocal();
    if (parsed == null) return '-';
    final hh = parsed.hour.toString().padLeft(2, '0');
    final mm = parsed.minute.toString().padLeft(2, '0');
    return '$hh:$mm';
  }

  /// Format ISO timestamp menjadi `29 Nov 2026, 07:35`.
  static String formatTimestampFull(String? isoTimestamp) {
    if (isoTimestamp == null || isoTimestamp.isEmpty) return '-';
    final parsed = DateTime.tryParse(isoTimestamp)?.toLocal();
    if (parsed == null) return '-';
    final monthName = _monthsShort[parsed.month - 1];
    final hh = parsed.hour.toString().padLeft(2, '0');
    final mm = parsed.minute.toString().padLeft(2, '0');
    return '${parsed.day} $monthName ${parsed.year}, $hh:$mm';
  }

  /// Format `DateTime` menjadi `YYYY-MM-DD`.
  static String toIsoDate(DateTime dt) {
    final y = dt.year.toString().padLeft(4, '0');
    final m = dt.month.toString().padLeft(2, '0');
    final d = dt.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }
}
