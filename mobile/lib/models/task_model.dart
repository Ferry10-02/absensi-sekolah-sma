class StudentTaskAiSummary {
  const StudentTaskAiSummary({
    required this.gradeLetter,
    required this.summaryFeedback,
    required this.strengths,
    required this.improvements,
  });

  final String gradeLetter;
  final String summaryFeedback;
  final List<String> strengths;
  final List<String> improvements;

  factory StudentTaskAiSummary.fromJson(Map<String, dynamic> json) {
    return StudentTaskAiSummary(
      gradeLetter: (json['gradeLetter'] as String?) ?? '-',
      summaryFeedback: (json['summaryFeedback'] as String?) ?? '',
      strengths: ((json['strengths'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .toList(),
      improvements: ((json['improvements'] as List<dynamic>?) ?? const [])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

class StudentTaskSubmission {
  const StudentTaskSubmission({
    required this.id,
    required this.answerText,
    required this.attachmentUrl,
    required this.notes,
    required this.submittedAt,
    required this.isLate,
    required this.status,
    required this.isGradeShared,
    required this.sharedAt,
    required this.finalScore,
    required this.teacherFeedback,
    required this.gradedAt,
    required this.aiSummary,
  });

  final String id;
  final String answerText;
  final String attachmentUrl;
  final String notes;
  final String submittedAt;
  final bool isLate;
  final String status;
  final bool isGradeShared;
  final String? sharedAt;
  final num? finalScore;
  final String teacherFeedback;
  final String? gradedAt;
  final StudentTaskAiSummary? aiSummary;

  factory StudentTaskSubmission.fromJson(Map<String, dynamic> json) {
    final rawAi = json['aiSummary'];
    return StudentTaskSubmission(
      id: (json['id'] as String?) ?? '',
      answerText: (json['answerText'] as String?) ?? '',
      attachmentUrl: (json['attachmentUrl'] as String?) ?? '',
      notes: (json['notes'] as String?) ?? '',
      submittedAt: (json['submittedAt'] as String?) ?? '',
      isLate: (json['isLate'] as bool?) ?? false,
      status: (json['status'] as String?) ?? 'dikumpulkan',
      isGradeShared: (json['isGradeShared'] as bool?) ?? false,
      sharedAt: json['sharedAt'] as String?,
      finalScore: json['finalScore'] as num?,
      teacherFeedback: (json['teacherFeedback'] as String?) ?? '',
      gradedAt: json['gradedAt'] as String?,
      aiSummary: rawAi is Map<String, dynamic>
          ? StudentTaskAiSummary.fromJson(rawAi)
          : null,
    );
  }
}

class StudentTaskItem {
  const StudentTaskItem({
    required this.id,
    required this.classId,
    required this.className,
    required this.subjectId,
    required this.subjectCode,
    required this.subjectName,
    required this.teacherName,
    required this.title,
    required this.description,
    required this.dueDate,
    required this.maxScore,
    required this.status,
    required this.createdAt,
    required this.submissionStatus,
    required this.mySubmission,
  });

  final String id;
  final String classId;
  final String className;
  final String subjectId;
  final String subjectCode;
  final String subjectName;
  final String teacherName;
  final String title;
  final String description;
  final String dueDate;
  final int maxScore;
  final String status;
  final String createdAt;
  final String submissionStatus; // belum_dikumpulkan | dikumpulkan | dinilai
  final StudentTaskSubmission? mySubmission;

  bool get isGraded =>
      submissionStatus == 'dinilai' && (mySubmission?.isGradeShared ?? false);
  bool get isSubmitted => mySubmission != null;
  bool get isOpenForSubmission => status == 'aktif' && !isGraded;

  factory StudentTaskItem.fromJson(Map<String, dynamic> json) {
    final rawSub = json['mySubmission'];
    return StudentTaskItem(
      id: (json['id'] as String?) ?? '',
      classId: (json['classId'] as String?) ?? '',
      className: (json['className'] as String?) ?? '',
      subjectId: (json['subjectId'] as String?) ?? '',
      subjectCode: (json['subjectCode'] as String?) ?? '',
      subjectName: (json['subjectName'] as String?) ?? '',
      teacherName: (json['teacherName'] as String?) ?? '',
      title: (json['title'] as String?) ?? '',
      description: (json['description'] as String?) ?? '',
      dueDate: (json['dueDate'] as String?) ?? '',
      maxScore: (json['maxScore'] as num?)?.toInt() ?? 100,
      status: (json['status'] as String?) ?? 'aktif',
      createdAt: (json['createdAt'] as String?) ?? '',
      submissionStatus:
          (json['submissionStatus'] as String?) ?? 'belum_dikumpulkan',
      mySubmission: rawSub is Map<String, dynamic>
          ? StudentTaskSubmission.fromJson(rawSub)
          : null,
    );
  }
}
