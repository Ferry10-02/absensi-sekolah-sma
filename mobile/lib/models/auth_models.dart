class AuthUser {
  const AuthUser({
    required this.id,
    required this.email,
    required this.name,
    required this.role,
    required this.isActive,
    this.studentId,
    this.studentClassId,
  });

  final String id;
  final String email;
  final String name;
  final String role;
  final bool isActive;
  final String? studentId;
  final String? studentClassId;

  bool get isStudent => role == 'siswa';

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: (json['id'] as String?) ?? '',
      email: (json['email'] as String?) ?? '',
      name: (json['name'] as String?) ?? '-',
      role: (json['role'] as String?) ?? '',
      isActive: (json['isActive'] as bool?) ?? true,
      studentId: json['studentId'] as String?,
      studentClassId: json['studentClassId'] as String?,
    );
  }
}

class LoginResponse {
  const LoginResponse({
    required this.user,
    required this.accessToken,
    required this.refreshToken,
    required this.expiresIn,
  });

  final AuthUser user;
  final String accessToken;
  final String refreshToken;
  final int expiresIn;

  factory LoginResponse.fromJson(Map<String, dynamic> json) {
    final userJson = (json['user'] as Map<String, dynamic>?) ?? const {};
    return LoginResponse(
      user: AuthUser.fromJson(userJson),
      accessToken: (json['accessToken'] as String?) ?? '',
      refreshToken: (json['refreshToken'] as String?) ?? '',
      expiresIn: (json['expiresIn'] as num?)?.toInt() ?? 3600,
    );
  }
}
