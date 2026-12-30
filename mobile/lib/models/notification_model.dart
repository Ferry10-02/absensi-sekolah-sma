class StudentNotification {
  const StudentNotification({
    required this.id,
    required this.title,
    required this.message,
    required this.category,
    required this.linkTo,
    required this.isRead,
    this.readAt,
    required this.createdAt,
  });

  final String id;
  final String title;
  final String message;
  final String category; // jadwal | sesi | izin | sistem
  final String linkTo;
  final bool isRead;
  final String? readAt;
  final String createdAt;

  StudentNotification copyWith({bool? isRead, String? readAt}) {
    return StudentNotification(
      id: id,
      title: title,
      message: message,
      category: category,
      linkTo: linkTo,
      isRead: isRead ?? this.isRead,
      readAt: readAt ?? this.readAt,
      createdAt: createdAt,
    );
  }

  factory StudentNotification.fromJson(Map<String, dynamic> json) {
    return StudentNotification(
      id: (json['id'] as String?) ?? '',
      title: (json['title'] as String?) ?? '-',
      message: (json['message'] as String?) ?? '',
      category: (json['category'] as String?) ?? 'sistem',
      linkTo: (json['linkTo'] as String?) ?? '',
      isRead: (json['isRead'] as bool?) ?? false,
      readAt: json['readAt'] as String?,
      createdAt: (json['createdAt'] as String?) ?? '',
    );
  }
}

class NotificationBundle {
  const NotificationBundle({
    required this.items,
    required this.unreadCount,
  });

  final List<StudentNotification> items;
  final int unreadCount;

  factory NotificationBundle.fromJson(Map<String, dynamic> json) {
    final rawList = (json['items'] as List<dynamic>?) ?? const [];
    final items = rawList
        .whereType<Map<String, dynamic>>()
        .map(StudentNotification.fromJson)
        .toList();
    return NotificationBundle(
      items: items,
      unreadCount: (json['unreadCount'] as num?)?.toInt() ??
          items.where((n) => !n.isRead).length,
    );
  }
}
