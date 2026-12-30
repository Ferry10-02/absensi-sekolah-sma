class StudentAnnouncement {
  const StudentAnnouncement({
    required this.id,
    required this.title,
    required this.content,
    required this.priority,
    required this.targetClassName,
    required this.authorName,
    required this.authorRole,
    required this.createdAt,
  });

  final String id;
  final String title;
  final String content;
  final String priority; // 'normal' | 'penting'
  final String targetClassName;
  final String authorName;
  final String authorRole;
  final String createdAt;

  bool get isImportant => priority.toLowerCase() == 'penting';

  factory StudentAnnouncement.fromJson(Map<String, dynamic> json) {
    return StudentAnnouncement(
      id: (json['id'] as String?) ?? '',
      title: (json['title'] as String?) ?? 'Pengumuman Sekolah',
      content: (json['content'] as String?) ?? '',
      priority: (json['priority'] as String?) ?? 'normal',
      targetClassName: (json['targetClassName'] as String?) ?? 'Seluruh Sekolah',
      authorName: (json['authorName'] as String?) ?? 'Sekolah',
      authorRole: (json['authorRole'] as String?) ?? 'admin',
      createdAt: (json['createdAt'] as String?) ?? '',
    );
  }
}
