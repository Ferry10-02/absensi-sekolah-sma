import '../core/network/dio_client.dart';
import '../models/announcement_model.dart';
import '../models/attendance_models.dart';
import '../models/dashboard_model.dart';
import '../models/leave_request_model.dart';
import '../models/notification_model.dart';
import '../models/schedule_model.dart';
import '../models/statistics_model.dart';
import '../models/student_profile.dart';
import '../models/task_model.dart';

/// Layanan seluruh data siswa melalui REST API Backend Express.js (`/api/siswa/*`).
class SiswaService {
  SiswaService({required this.client});

  final DioClient client;

  Future<StudentDashboardData> getDashboard() async {
    final res = await client.get('/siswa/dashboard');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return StudentDashboardData.fromJson(data);
  }

  Future<StudentProfile> getProfile() async {
    final res = await client.get('/siswa/me');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return StudentProfile.fromJson(data);
  }

  /// Hanya mengirim kolom kontak/pribadi/avatar yang diizinkan backend.
  Future<StudentProfile> updateProfile({
    String? phone,
    String? address,
    String? parentName,
    String? parentPhone,
    String? avatarUrl,
  }) async {
    final payload = <String, dynamic>{};
    if (phone != null) payload['phone'] = phone.trim();
    if (address != null) payload['address'] = address.trim();
    if (parentName != null) payload['parentName'] = parentName.trim();
    if (parentPhone != null) payload['parentPhone'] = parentPhone.trim();
    if (avatarUrl != null) payload['avatarUrl'] = avatarUrl.trim();

    final res = await client.patch('/siswa/profile', data: payload);
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return StudentProfile.fromJson(data);
  }

  Future<ScheduleBundle> getSchedules({String day = 'ALL'}) async {
    final res = await client.get(
      '/siswa/schedules',
      queryParameters: {'day': day},
    );
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return ScheduleBundle.fromJson(data);
  }

  Future<List<ActiveAttendanceSession>> getActiveSessions() async {
    final res = await client.get('/siswa/sessions/active');
    final list = (res['data'] as List<dynamic>?) ?? const [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(ActiveAttendanceSession.fromJson)
        .toList();
  }

  Future<void> enrollFace({
    required List<double> descriptor,
    required bool livenessPassed,
    double qualityScore = 0.9,
  }) async {
    await client.post(
      '/siswa/face/enroll',
      data: {
        'descriptor': descriptor,
        'livenessPassed': livenessPassed,
        'qualityScore': qualityScore,
      },
    );
  }

  Future<CheckInResult> submitCheckIn({
    required String sessionId,
    required double latitude,
    required double longitude,
    double? accuracyMeters,
    bool faceVerified = false,
    bool livenessPassed = false,
    List<double>? faceDescriptor,
  }) async {
    final res = await client.post(
      '/siswa/attendance/check-in',
      data: {
        'sessionId': sessionId,
        'latitude': latitude,
        'longitude': longitude,
        'accuracyMeters': ?accuracyMeters,
        'faceVerified': faceVerified,
        'livenessPassed': livenessPassed,
        'faceDescriptor': ?faceDescriptor,
      },
    );
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    final message = res['message'] as String?;
    return CheckInResult.fromJson(data, message: message);
  }

  Future<AttendanceHistoryPage> getAttendanceHistory({
    int page = 1,
    int limit = 20,
    String period = 'all',
    String status = 'ALL',
    String? startDate,
    String? endDate,
  }) async {
    final params = <String, dynamic>{
      'page': page,
      'limit': limit,
      'period': period,
      'status': status,
      if (startDate != null && startDate.isNotEmpty) 'startDate': startDate,
      if (endDate != null && endDate.isNotEmpty) 'endDate': endDate,
    };
    final res = await client.get(
      '/siswa/attendance/history',
      queryParameters: params,
    );
    final rawItems = (res['data'] as List<dynamic>?) ?? const [];
    final rawMeta = (res['meta'] as Map<String, dynamic>?) ?? const {};
    return AttendanceHistoryPage(
      items: rawItems
          .whereType<Map<String, dynamic>>()
          .map(AttendanceHistoryItem.fromJson)
          .toList(),
      meta: PaginationMeta.fromJson(rawMeta),
    );
  }

  Future<AttendanceStatistics> getStatistics() async {
    final res = await client.get('/siswa/statistics');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return AttendanceStatistics.fromJson(data);
  }

  Future<NotificationBundle> getNotifications() async {
    final res = await client.get('/siswa/notifications');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return NotificationBundle.fromJson(data);
  }

  Future<StudentNotification> markNotificationRead(String id) async {
    final res = await client.patch('/siswa/notifications/$id/read');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return StudentNotification.fromJson(data);
  }

  Future<void> markAllNotificationsRead() async {
    await client.patch('/siswa/notifications/read-all');
  }

  Future<List<StudentTaskItem>> getTasks() async {
    final res = await client.get('/siswa/tasks');
    final raw = (res['data'] as List<dynamic>?) ?? const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(StudentTaskItem.fromJson)
        .toList();
  }

  Future<void> submitTask({
    required String taskId,
    required String answerText,
    String attachmentUrl = '',
    String notes = '',
  }) async {
    await client.post(
      '/siswa/tasks/$taskId/submit',
      data: {
        'answerText': answerText,
        'attachmentUrl': attachmentUrl,
        'notes': notes,
      },
    );
  }

  Future<List<StudentLeaveRequest>> getLeaveRequests() async {
    final res = await client.get('/siswa/leave-requests');
    final raw = (res['data'] as List<dynamic>?) ?? const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(StudentLeaveRequest.fromJson)
        .toList();
  }

  Future<StudentLeaveRequest> submitLeaveRequest({
    required String type,
    required String date,
    required String reason,
    String attachmentUrl = '',
  }) async {
    final res = await client.post(
      '/siswa/leave-requests',
      data: {
        'type': type,
        'date': date,
        'reason': reason,
        'attachmentUrl': attachmentUrl,
      },
    );
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return StudentLeaveRequest.fromJson(data);
  }

  Future<List<StudentAnnouncement>> getAnnouncements() async {
    final res = await client.get('/siswa/announcements');
    final raw = (res['data'] as List<dynamic>?) ?? const [];
    return raw
        .whereType<Map<String, dynamic>>()
        .map(StudentAnnouncement.fromJson)
        .toList();
  }
}
