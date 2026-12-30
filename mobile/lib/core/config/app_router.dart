import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/attendance/attendance_screen.dart';
import '../../features/auth/login_screen.dart';
import '../../features/auth/splash_screen.dart';
import '../../features/dashboard/dashboard_screen.dart';
import '../../features/history/history_screen.dart';
import '../../features/history/statistics_screen.dart';
import '../../features/leave/leave_requests_screen.dart';
import '../../features/notifications/notifications_screen.dart';
import '../../features/profile/profile_screen.dart';
import '../../features/schedule/schedule_screen.dart';
import '../../features/tasks/tasks_screen.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/main_shell.dart';

class _AuthRouterRefresh extends ChangeNotifier {
  void trigger() => notifyListeners();
}

CustomTransitionPage<void> _smoothFadeSlidePage({
  required GoRouterState state,
  required Widget child,
  Offset beginOffset = const Offset(0, 0.045),
}) {
  return CustomTransitionPage<void>(
    key: state.pageKey,
    child: child,
    transitionDuration: const Duration(milliseconds: 280),
    reverseTransitionDuration: const Duration(milliseconds: 220),
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      final curved = CurvedAnimation(
        parent: animation,
        curve: Curves.easeOutExpo,
        reverseCurve: Curves.easeInOutCubic,
      );
      return FadeTransition(
        opacity: curved,
        child: SlideTransition(
          position: Tween<Offset>(
            begin: beginOffset,
            end: Offset.zero,
          ).animate(curved),
          child: ScaleTransition(
            scale: Tween<double>(begin: 0.965, end: 1.0).animate(curved),
            child: child,
          ),
        ),
      );
    },
  );
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final refreshNotifier = _AuthRouterRefresh();
  ref.onDispose(refreshNotifier.dispose);

  ref.listen<AuthState>(authProvider, (_, _) {
    refreshNotifier.trigger();
  });

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refreshNotifier,
    redirect: (context, state) {
      final authState = ref.read(authProvider);
      final location = state.matchedLocation;

      final isSplash = location == '/splash';
      final isLogin = location == '/login';

      if (authState.status == AuthStatus.initial ||
          authState.status == AuthStatus.checking ||
          authState.status == AuthStatus.offlineError) {
        return isSplash ? null : '/splash';
      }

      if (authState.status == AuthStatus.unauthenticated) {
        return isLogin ? null : '/login';
      }

      if (authState.status == AuthStatus.authenticated) {
        if (isSplash || isLogin) return '/dashboard';
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          beginOffset: Offset.zero,
          child: const SplashScreen(),
        ),
      ),
      GoRoute(
        path: '/login',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          child: const LoginScreen(),
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return MainShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/dashboard',
                builder: (context, state) => const DashboardScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/schedule',
                builder: (context, state) => const ScheduleScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/attendance',
                builder: (context, state) => const AttendanceScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/history',
                builder: (context, state) => const HistoryScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (context, state) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/statistics',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          beginOffset: const Offset(0.04, 0),
          child: const StatisticsScreen(),
        ),
      ),
      GoRoute(
        path: '/notifications',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          beginOffset: const Offset(0.04, 0),
          child: const NotificationsScreen(),
        ),
      ),
      GoRoute(
        path: '/tasks',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          beginOffset: const Offset(0.04, 0),
          child: const TasksScreen(),
        ),
      ),
      GoRoute(
        path: '/leave-requests',
        pageBuilder: (context, state) => _smoothFadeSlidePage(
          state: state,
          beginOffset: const Offset(0.04, 0),
          child: const LeaveRequestsScreen(),
        ),
      ),
    ],
  );
});
