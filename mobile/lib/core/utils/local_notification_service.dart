import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

enum SipsiNotificationTopic {
  presensi,
  tugas,
  umum,
}

/// Layanan notifikasi HP (Android & iOS) untuk Presensi, Tugas, dan info Guru.
/// Menggunakan channel berprioritas tinggi (`Importance.max`) agar muncul sebagai
/// banner heads-up + bunyi + getar di HP Android 13+.
class LocalNotificationService {
  LocalNotificationService._();

  static final LocalNotificationService instance = LocalNotificationService._();

  static const AndroidNotificationChannel _presensiChannel =
      AndroidNotificationChannel(
    'sipsi_presensi_channel_v2',
    'Notifikasi Presensi SIPSI',
    description: 'Pemberitahuan sesi absensi dibuka dan konfirmasi check-in.',
    importance: Importance.max,
    playSound: true,
    enableVibration: true,
  );

  static const AndroidNotificationChannel _tugasChannel =
      AndroidNotificationChannel(
    'sipsi_tugas_channel_v2',
    'Notifikasi Tugas & Nilai SIPSI',
    description:
        'Pemberitahuan tugas baru dari guru, pengumpulan tugas, dan nilai dibagikan.',
    importance: Importance.max,
    playSound: true,
    enableVibration: true,
  );

  static const AndroidNotificationChannel _generalChannel =
      AndroidNotificationChannel(
    'sipsi_student_channel_v2',
    'Informasi SIPSI Student',
    description: 'Notifikasi jadwal dan pengumuman resmi sekolah.',
    importance: Importance.high,
    playSound: true,
    enableVibration: true,
  );

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  bool _initialized = false;
  bool _permissionRequested = false;
  void Function(String payload)? _onNotificationTap;

  void setOnNotificationTap(void Function(String payload)? handler) {
    _onNotificationTap = handler;
  }

  Future<void> initialize() async {
    if (_initialized || kIsWeb) return;

    const androidSettings =
        AndroidInitializationSettings('@mipmap/ic_launcher');
    const darwinSettings = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    const settings = InitializationSettings(
      android: androidSettings,
      iOS: darwinSettings,
    );

    try {
      await _plugin.initialize(
        settings: settings,
        onDidReceiveNotificationResponse: (response) {
          final payload = response.payload;
          if (payload != null && payload.isNotEmpty) {
            _onNotificationTap?.call(payload);
          }
        },
      );
      final androidPlugin = _plugin.resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.createNotificationChannel(_presensiChannel);
      await androidPlugin?.createNotificationChannel(_tugasChannel);
      await androidPlugin?.createNotificationChannel(_generalChannel);
      _initialized = true;
    } catch (_) {
      // Abaikan pada lingkungan unit test tanpa platform channel.
    }
  }

  Future<bool> requestPermissionIfNeeded({bool force = false}) async {
    if (kIsWeb) return false;
    if (_permissionRequested && !force) return true;
    _permissionRequested = true;

    try {
      if (!_initialized) {
        await initialize();
      }
      final androidGranted = await _plugin
          .resolvePlatformSpecificImplementation<
              AndroidFlutterLocalNotificationsPlugin>()
          ?.requestNotificationsPermission();
      await _plugin
          .resolvePlatformSpecificImplementation<
              IOSFlutterLocalNotificationsPlugin>()
          ?.requestPermissions(alert: true, badge: true, sound: true);
      return androidGranted ?? true;
    } catch (_) {
      return false;
    }
  }

  Future<void> showNotification({
    required int id,
    required String title,
    required String body,
    SipsiNotificationTopic topic = SipsiNotificationTopic.umum,
    String? payload,
  }) async {
    if (kIsWeb) return;
    if (!_initialized) {
      await initialize();
    }
    if (!_initialized) return;

    final channel = switch (topic) {
      SipsiNotificationTopic.presensi => _presensiChannel,
      SipsiNotificationTopic.tugas => _tugasChannel,
      SipsiNotificationTopic.umum => _generalChannel,
    };

    final details = NotificationDetails(
      android: AndroidNotificationDetails(
        channel.id,
        channel.name,
        channelDescription: channel.description,
        importance: Importance.max,
        priority: Priority.high,
        playSound: true,
        enableVibration: true,
        ticker: title,
        styleInformation: BigTextStyleInformation(body),
      ),
      iOS: const DarwinNotificationDetails(
        presentAlert: true,
        presentBadge: true,
        presentSound: true,
      ),
    );

    try {
      await _plugin.show(
        id: id,
        title: title,
        body: body,
        notificationDetails: details,
        payload: payload,
      );
    } catch (_) {
      // Aman diabaikan bila izin notifikasi belum diberikan.
    }
  }

  Future<void> showPresensiNotification({
    required String title,
    required String body,
    int? id,
    String payload = '/attendance',
  }) {
    return showNotification(
      id: id ?? (DateTime.now().millisecondsSinceEpoch & 0x7FFFFFFF),
      title: title,
      body: body,
      topic: SipsiNotificationTopic.presensi,
      payload: payload,
    );
  }

  Future<void> showTugasNotification({
    required String title,
    required String body,
    int? id,
    String payload = '/tasks',
  }) {
    return showNotification(
      id: id ?? ((DateTime.now().millisecondsSinceEpoch + 17) & 0x7FFFFFFF),
      title: title,
      body: body,
      topic: SipsiNotificationTopic.tugas,
      payload: payload,
    );
  }
}
