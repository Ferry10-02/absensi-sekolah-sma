class StudentProfile {
  const StudentProfile({
    required this.id,
    required this.profileId,
    required this.name,
    required this.email,
    required this.phone,
    required this.address,
    required this.avatarUrl,
    required this.nis,
    required this.nisn,
    required this.gender,
    required this.classId,
    required this.className,
    required this.grade,
    required this.major,
    required this.room,
    required this.academicYear,
    required this.parentName,
    required this.parentPhone,
    required this.mobileAccountStatus,
    required this.faceEnrollmentStatus,
  });

  final String id;
  final String profileId;
  final String name;
  final String email;
  final String phone;
  final String address;
  final String avatarUrl;
  final String nis;
  final String nisn;
  final String gender;
  final String classId;
  final String className;
  final String grade;
  final String major;
  final String room;
  final String academicYear;
  final String parentName;
  final String parentPhone;
  final String mobileAccountStatus;
  final String faceEnrollmentStatus;

  String get initials {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'S';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first[0]}${parts[1][0]}'.toUpperCase();
  }

  factory StudentProfile.fromJson(Map<String, dynamic> json) {
    return StudentProfile(
      id: (json['id'] as String?) ?? '',
      profileId: (json['profileId'] as String?) ?? '',
      name: (json['name'] as String?) ?? '-',
      email: (json['email'] as String?) ?? '-',
      phone: (json['phone'] as String?) ?? '',
      address: (json['address'] as String?) ?? '',
      avatarUrl: (json['avatarUrl'] as String?) ?? '',
      nis: (json['nis'] as String?) ?? '-',
      nisn: (json['nisn'] as String?) ?? '-',
      gender: (json['gender'] as String?) ?? 'L',
      classId: (json['classId'] as String?) ?? '',
      className: (json['className'] as String?) ?? '-',
      grade: (json['grade'] as String?) ?? '',
      major: (json['major'] as String?) ?? '',
      room: (json['room'] as String?) ?? '',
      academicYear: (json['academicYear'] as String?) ?? '2026/2027',
      parentName: (json['parentName'] as String?) ?? '',
      parentPhone: (json['parentPhone'] as String?) ?? '',
      mobileAccountStatus: (json['mobileAccountStatus'] as String?) ?? 'aktif',
      faceEnrollmentStatus:
          (json['faceEnrollmentStatus'] as String?) ?? 'belum_daftar',
    );
  }
}
