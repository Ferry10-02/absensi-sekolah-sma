class ActiveAttendanceSession {
  const ActiveAttendanceSession({
    required this.id,
    required this.className,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.room,
    required this.durationMinutes,
    required this.radiusMeters,
    required this.schoolName,
    required this.schoolLatitude,
    required this.schoolLongitude,
    required this.subjectCode,
    required this.subjectName,
    required this.teacherName,
    required this.status,
    required this.alreadyCheckedIn,
    required this.myAttendanceStatus,
    this.checkInAt,
    this.gpsDistanceMeters,
  });

  final String id;
  final String className;
  final String date;
  final String startTime;
  final String endTime;
  final String room;
  final int durationMinutes;
  final int radiusMeters;
  final String schoolName;
  final double schoolLatitude;
  final double schoolLongitude;
  final String subjectCode;
  final String subjectName;
  final String teacherName;
  final String status;
  final bool alreadyCheckedIn;
  final String myAttendanceStatus;
  final String? checkInAt;
  final double? gpsDistanceMeters;

  factory ActiveAttendanceSession.fromJson(Map<String, dynamic> json) {
    return ActiveAttendanceSession(
      id: (json['id'] as String?) ?? '',
      className: (json['className'] as String?) ?? '-',
      date: (json['date'] as String?) ?? '-',
      startTime: (json['startTime'] as String?) ?? '-',
      endTime: (json['endTime'] as String?) ?? '-',
      room: (json['room'] as String?) ?? '-',
      durationMinutes: (json['durationMinutes'] as num?)?.toInt() ?? 90,
      radiusMeters: (json['radiusMeters'] as num?)?.toInt() ?? 100,
      schoolName: (json['schoolName'] as String?) ?? 'SMA Negeri SIPSI',
      schoolLatitude: (json['schoolLatitude'] as num?)?.toDouble() ?? -6.917464,
      schoolLongitude:
          (json['schoolLongitude'] as num?)?.toDouble() ?? 107.619123,
      subjectCode: (json['subjectCode'] as String?) ?? '-',
      subjectName: (json['subjectName'] as String?) ?? '-',
      teacherName: (json['teacherName'] as String?) ?? '-',
      status: (json['status'] as String?) ?? 'berlangsung',
      alreadyCheckedIn: (json['alreadyCheckedIn'] as bool?) ?? false,
      myAttendanceStatus: (json['myAttendanceStatus'] as String?) ?? 'tidak_hadir',
      checkInAt: json['checkInAt'] as String?,
      gpsDistanceMeters: (json['gpsDistanceMeters'] as num?)?.toDouble(),
    );
  }
}

class CheckInResult {
  const CheckInResult({
    required this.recordId,
    required this.sessionId,
    required this.status,
    required this.checkInAt,
    required this.distanceMeters,
    required this.message,
    this.faceVerified = false,
    this.faceConfidence,
  });

  final String recordId;
  final String sessionId;
  final String status;
  final String checkInAt;
  final double distanceMeters;
  final String message;
  final bool faceVerified;
  final double? faceConfidence;

  factory CheckInResult.fromJson(
    Map<String, dynamic> json, {
    String? message,
  }) {
    return CheckInResult(
      recordId: (json['recordId'] as String?) ?? '',
      sessionId: (json['sessionId'] as String?) ?? '',
      status: (json['status'] as String?) ?? 'hadir',
      checkInAt: (json['checkInAt'] as String?) ?? '',
      distanceMeters: (json['distanceMeters'] as num?)?.toDouble() ?? 0,
      message: message ?? 'Presensi berhasil dicatat.',
      faceVerified: (json['faceVerified'] as bool?) ?? false,
      faceConfidence: (json['faceConfidence'] as num?)?.toDouble(),
    );
  }
}

class AttendanceHistoryItem {
  const AttendanceHistoryItem({
    required this.id,
    required this.sessionId,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.sessionTime,
    required this.subjectCode,
    required this.subjectName,
    required this.teacherName,
    required this.status,
    this.checkInAt,
    this.gpsDistanceMeters,
    required this.verificationMethod,
    required this.notes,
  });

  final String id;
  final String sessionId;
  final String date;
  final String startTime;
  final String endTime;
  final String sessionTime;
  final String subjectCode;
  final String subjectName;
  final String teacherName;
  final String status;
  final String? checkInAt;
  final double? gpsDistanceMeters;
  final String verificationMethod;
  final String notes;

  factory AttendanceHistoryItem.fromJson(Map<String, dynamic> json) {
    return AttendanceHistoryItem(
      id: (json['id'] as String?) ?? '',
      sessionId: (json['sessionId'] as String?) ?? '',
      date: (json['date'] as String?) ?? '-',
      startTime: (json['startTime'] as String?) ?? '-',
      endTime: (json['endTime'] as String?) ?? '-',
      sessionTime: (json['sessionTime'] as String?) ?? '-',
      subjectCode: (json['subjectCode'] as String?) ?? '-',
      subjectName: (json['subjectName'] as String?) ?? '-',
      teacherName: (json['teacherName'] as String?) ?? '-',
      status: (json['status'] as String?) ?? 'tidak_hadir',
      checkInAt: json['checkInAt'] as String?,
      gpsDistanceMeters: (json['gpsDistanceMeters'] as num?)?.toDouble(),
      verificationMethod: (json['verificationMethod'] as String?) ?? 'belum_absen',
      notes: (json['notes'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'sessionId': sessionId,
        'date': date,
        'startTime': startTime,
        'endTime': endTime,
        'sessionTime': sessionTime,
        'subjectCode': subjectCode,
        'subjectName': subjectName,
        'teacherName': teacherName,
        'status': status,
        'checkInAt': checkInAt,
        'gpsDistanceMeters': gpsDistanceMeters,
        'verificationMethod': verificationMethod,
        'notes': notes,
      };
}

class PaginationMeta {
  const PaginationMeta({
    required this.page,
    required this.limit,
    required this.total,
    required this.totalPages,
  });

  final int page;
  final int limit;
  final int total;
  final int totalPages;

  bool get hasMore => page < totalPages;

  factory PaginationMeta.fromJson(Map<String, dynamic> json) {
    return PaginationMeta(
      page: (json['page'] as num?)?.toInt() ?? 1,
      limit: (json['limit'] as num?)?.toInt() ?? 20,
      total: (json['total'] as num?)?.toInt() ?? 0,
      totalPages: (json['totalPages'] as num?)?.toInt() ?? 1,
    );
  }
}

class AttendanceHistoryPage {
  const AttendanceHistoryPage({
    required this.items,
    required this.meta,
    this.isFromCache = false,
  });

  final List<AttendanceHistoryItem> items;
  final PaginationMeta meta;
  final bool isFromCache;
}
