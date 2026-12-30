class MonthlyAttendanceStat {
  const MonthlyAttendanceStat({
    required this.month,
    required this.label,
    required this.total,
    required this.hadir,
    required this.terlambat,
    required this.izin,
    required this.sakit,
    required this.alpa,
    required this.attendancePercentage,
  });

  final String month;
  final String label;
  final int total;
  final int hadir;
  final int terlambat;
  final int izin;
  final int sakit;
  final int alpa;
  final double attendancePercentage;

  factory MonthlyAttendanceStat.fromJson(Map<String, dynamic> json) {
    return MonthlyAttendanceStat(
      month: (json['month'] as String?) ?? '',
      label: (json['label'] as String?) ?? '-',
      total: (json['total'] as num?)?.toInt() ?? 0,
      hadir: (json['hadir'] as num?)?.toInt() ?? 0,
      terlambat: (json['terlambat'] as num?)?.toInt() ?? 0,
      izin: (json['izin'] as num?)?.toInt() ?? 0,
      sakit: (json['sakit'] as num?)?.toInt() ?? 0,
      alpa: (json['alpa'] as num?)?.toInt() ?? 0,
      attendancePercentage:
          (json['attendancePercentage'] as num?)?.toDouble() ?? 0,
    );
  }
}

class AttendanceStatistics {
  const AttendanceStatistics({
    required this.totalRecords,
    required this.hadir,
    required this.terlambat,
    required this.izin,
    required this.sakit,
    required this.alpa,
    required this.attendancePercentage,
    required this.monthly,
  });

  final int totalRecords;
  final int hadir;
  final int terlambat;
  final int izin;
  final int sakit;
  final int alpa;
  final double attendancePercentage;
  final List<MonthlyAttendanceStat> monthly;

  factory AttendanceStatistics.fromJson(Map<String, dynamic> json) {
    final monthlyRaw = (json['monthly'] as List<dynamic>?) ?? const [];
    return AttendanceStatistics(
      totalRecords: (json['totalRecords'] as num?)?.toInt() ?? 0,
      hadir: (json['hadir'] as num?)?.toInt() ?? 0,
      terlambat: (json['terlambat'] as num?)?.toInt() ?? 0,
      izin: (json['izin'] as num?)?.toInt() ?? 0,
      sakit: (json['sakit'] as num?)?.toInt() ?? 0,
      alpa: (json['alpa'] as num?)?.toInt() ?? 0,
      attendancePercentage:
          (json['attendancePercentage'] as num?)?.toDouble() ?? 0,
      monthly: monthlyRaw
          .whereType<Map<String, dynamic>>()
          .map(MonthlyAttendanceStat.fromJson)
          .toList(),
    );
  }
}
