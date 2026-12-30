class ScheduleItem {
  const ScheduleItem({
    required this.id,
    required this.dayOfWeek,
    required this.dayName,
    required this.startTime,
    required this.endTime,
    required this.room,
    required this.className,
    required this.subjectId,
    required this.subjectCode,
    required this.subjectName,
    required this.teacherName,
    required this.isToday,
    required this.status,
    this.activeSessionId,
    this.sessionStatus,
    this.myAttendanceStatus,
  });

  final String id;
  final int dayOfWeek;
  final String dayName;
  final String startTime;
  final String endTime;
  final String room;
  final String className;
  final String subjectId;
  final String subjectCode;
  final String subjectName;
  final String teacherName;
  final bool isToday;
  final String status; // berlangsung | selesai | akan_datang | terjadwal
  final String? activeSessionId;
  final String? sessionStatus;
  final String? myAttendanceStatus;

  factory ScheduleItem.fromJson(Map<String, dynamic> json) {
    return ScheduleItem(
      id: (json['id'] as String?) ?? '',
      dayOfWeek: (json['dayOfWeek'] as num?)?.toInt() ?? 1,
      dayName: (json['dayName'] as String?) ?? '-',
      startTime: (json['startTime'] as String?) ?? '-',
      endTime: (json['endTime'] as String?) ?? '-',
      room: (json['room'] as String?) ?? '-',
      className: (json['className'] as String?) ?? '-',
      subjectId: (json['subjectId'] as String?) ?? '',
      subjectCode: (json['subjectCode'] as String?) ?? '-',
      subjectName: (json['subjectName'] as String?) ?? '-',
      teacherName: (json['teacherName'] as String?) ?? '-',
      isToday: (json['isToday'] as bool?) ?? false,
      status: (json['status'] as String?) ?? 'terjadwal',
      activeSessionId: json['activeSessionId'] as String?,
      sessionStatus: json['sessionStatus'] as String?,
      myAttendanceStatus: json['myAttendanceStatus'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'dayOfWeek': dayOfWeek,
        'dayName': dayName,
        'startTime': startTime,
        'endTime': endTime,
        'room': room,
        'className': className,
        'subjectId': subjectId,
        'subjectCode': subjectCode,
        'subjectName': subjectName,
        'teacherName': teacherName,
        'isToday': isToday,
        'status': status,
        'activeSessionId': activeSessionId,
        'sessionStatus': sessionStatus,
        'myAttendanceStatus': myAttendanceStatus,
      };
}

class ScheduleBundle {
  const ScheduleBundle({
    required this.todayDayName,
    required this.todayDate,
    required this.className,
    required this.todaySchedules,
    required this.schedules,
    this.isFromCache = false,
  });

  final String todayDayName;
  final String todayDate;
  final String className;
  final List<ScheduleItem> todaySchedules;
  final List<ScheduleItem> schedules;
  final bool isFromCache;

  factory ScheduleBundle.fromJson(
    Map<String, dynamic> json, {
    bool isFromCache = false,
  }) {
    final todayList = (json['todaySchedules'] as List<dynamic>?) ?? const [];
    final allList = (json['schedules'] as List<dynamic>?) ?? const [];
    return ScheduleBundle(
      todayDayName: (json['todayDayName'] as String?) ?? '-',
      todayDate: (json['todayDate'] as String?) ?? '-',
      className: (json['className'] as String?) ?? '-',
      todaySchedules: todayList
          .whereType<Map<String, dynamic>>()
          .map(ScheduleItem.fromJson)
          .toList(),
      schedules: allList
          .whereType<Map<String, dynamic>>()
          .map(ScheduleItem.fromJson)
          .toList(),
      isFromCache: isFromCache,
    );
  }

  Map<String, dynamic> toJson() => {
        'todayDayName': todayDayName,
        'todayDate': todayDate,
        'className': className,
        'todaySchedules': todaySchedules.map((e) => e.toJson()).toList(),
        'schedules': schedules.map((e) => e.toJson()).toList(),
      };
}
