class StudentLeaveRequest {
  const StudentLeaveRequest({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.studentNis,
    required this.classId,
    required this.className,
    required this.type,
    required this.date,
    required this.reason,
    required this.attachmentUrl,
    required this.status,
    this.reviewedByName,
    required this.reviewNotes,
    this.reviewedAt,
    required this.syncedSessionCount,
    required this.createdAt,
  });

  final String id;
  final String studentId;
  final String studentName;
  final String studentNis;
  final String classId;
  final String className;
  final String type; // izin | sakit
  final String date; // YYYY-MM-DD
  final String reason;
  final String attachmentUrl;
  final String status; // menunggu | disetujui | ditolak
  final String? reviewedByName;
  final String reviewNotes;
  final String? reviewedAt;
  final int syncedSessionCount;
  final String createdAt;

  bool get isSick => type == 'sakit';
  bool get isPending => status == 'menunggu';
  bool get isApproved => status == 'disetujui';
  bool get isRejected => status == 'ditolak';

  factory StudentLeaveRequest.fromJson(Map<String, dynamic> json) {
    return StudentLeaveRequest(
      id: (json['id'] as String?) ?? '',
      studentId: (json['studentId'] as String?) ?? '',
      studentName: (json['studentName'] as String?) ?? '-',
      studentNis: (json['studentNis'] as String?) ?? '-',
      classId: (json['classId'] as String?) ?? '',
      className: (json['className'] as String?) ?? '-',
      type: (json['type'] as String?) ?? 'izin',
      date: (json['date'] as String?) ?? '',
      reason: (json['reason'] as String?) ?? '',
      attachmentUrl: (json['attachmentUrl'] as String?) ?? '',
      status: (json['status'] as String?) ?? 'menunggu',
      reviewedByName: json['reviewedByName'] as String?,
      reviewNotes: (json['reviewNotes'] as String?) ?? '',
      reviewedAt: json['reviewedAt'] as String?,
      syncedSessionCount: (json['syncedSessionCount'] as num?)?.toInt() ?? 0,
      createdAt: (json['createdAt'] as String?) ?? '',
    );
  }
}
