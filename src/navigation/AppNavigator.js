import { useCallback, useEffect } from 'react';
import { isFrancophone } from '../data/subjects';
import { hasClassUnits } from '../data/units';
import { createNavigationContainerRef, NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { onReminderTap } from '../lib/reminders';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { TeacherClasses } from '../screens/tabs/TeacherHome';
import TabBar, { tabsFor } from '../ui/TabBar';
import { C } from '../ui/tw';
import { useApp } from '../state/store';
import { calmMotion, noSlide } from '../lib/device';

import Splash from '../screens/onboarding/Splash';
import Welcome from '../screens/onboarding/Welcome';
import Language from '../screens/onboarding/Language';
import Register from '../screens/auth/Register';
import Login from '../screens/auth/Login';
import Otp from '../screens/auth/Otp';
import Forgot from '../screens/auth/Forgot';
import Reset from '../screens/auth/Reset';
import Role from '../screens/onboarding/Role';
import { ClassPick, ExamYear, SchoolKind, SchoolSystem, Series, Subjects } from '../screens/onboarding/ClassSteps';
import School from '../screens/onboarding/School';
import { Grade, Reminder, StudyTime } from '../screens/onboarding/PlanSteps';
import SetupDone from '../screens/onboarding/SetupDone';
import LinkChild from '../screens/onboarding/LinkChild';
import FollowChild from '../screens/onboarding/FollowChild';
import CreateClass from '../screens/onboarding/CreateClass';

import Home from '../screens/tabs/Home';
import Learn from '../screens/tabs/Learn';
import Lab from '../screens/tabs/Lab';
import Exams from '../screens/tabs/Exams';
import Me from '../screens/tabs/Me';

import Unit from '../screens/learn/Unit';
import Lesson from '../screens/learn/Lesson';
import Specimen from '../screens/learn/Specimen';
import LabRun from '../screens/lab/LabRun';
import Workbook from '../screens/lab/Workbook';
import Quiz from '../screens/exams/Quiz';
import ClassTest from '../screens/exams/ClassTest';
import ChildDetail from '../screens/tabs/ChildDetail';
import Timetable from '../screens/tabs/Timetable';
import StudySession from '../screens/study/StudySession';
import TestResults from '../screens/exams/TestResults';
import Paper1 from '../screens/exams/Paper1';
import Paper2 from '../screens/exams/Paper2';
import PastPapers from '../screens/past/PastPapers';
import PastPaper from '../screens/past/PastPaper';
import PastQuestion from '../screens/past/PastQuestion';
import PastSit from '../screens/past/PastSit';
import PastRead from '../screens/past/PastRead';
import PastClass from '../screens/past/PastClass';
import PastEdit from '../screens/past/PastEdit';
import PastEditor from '../screens/past/PastEditor';
import TestPapers from '../screens/past/TestPapers';
import TestPaper from '../screens/past/TestPaper';
import Results from '../screens/exams/Results';
import Tutor from '../screens/ai/Tutor';
import MarkAnswer from '../screens/ai/MarkAnswer';
import MarkAny from '../screens/ai/MarkAny';
import Workspace from '../screens/ai/Workspace';
import Paywall from '../screens/me/Paywall';
import Pay from '../screens/me/Pay';
import Voucher from '../screens/me/Voucher';
import AdminTabs, { ADMIN_TABS } from '../screens/admin/AdminTabs';
import AdminPerson from '../screens/admin/Person';
import AdminPrices from '../screens/admin/Prices';
import AdminStudio from '../screens/admin/Studio';
import AdminMessages from '../screens/admin/Messages';
import AdminReports from '../screens/admin/Reports';
import AdminAnnounce from '../screens/admin/Announce';
import AdminTeam from '../screens/admin/Team';
import AdminCommunity from '../screens/admin/Community';
import AdminKeys from '../screens/admin/Keys';
import AdminNight from '../screens/admin/Night';
import AdminLessons from '../screens/admin/Lessons';
import StudyChat from '../screens/study/StudyChat';
import AdminProblems from '../screens/admin/Problems';
import AdminAccount from '../screens/admin/Account';
import AdminNotices from '../screens/admin/Notices';
import AdminPartners from '../screens/admin/Partners';
import AdminPartner from '../screens/admin/Partner';
import AdminSecurity from '../screens/admin/Security';
import AdminSchools from '../screens/admin/Schools';
import Invite from '../screens/me/Invite';
import PartnerKind from '../screens/onboarding/PartnerKind';
import Offline from '../screens/me/Offline';
import ParentReport from '../screens/me/ParentReport';
import Notifications from '../screens/me/Notifications';
import Search from '../screens/me/Search';
import Settings from '../screens/me/Settings';
import AccessReminder from '../ui/AccessReminder';
import Upgrade from '../ui/Upgrade';
import AiProfile from '../screens/me/AiProfile';
import JoinClass from '../screens/me/JoinClass';
import Legal from '../screens/me/Legal';
import Topics from '../screens/learn/Topics';
import Models from '../screens/learn/Models';
import LabList from '../screens/lab/LabList';
import ExamMenu from '../screens/exams/ExamMenu';

export const navRef = createNavigationContainerRef();

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

// Screens change with the phone's own transitions, drawn outside JavaScript, so
// they stay smooth on entry-level phones; screens left behind are frozen and do
// not redraw until they are shown again. Anyone who asked their phone to
// reduce motion gets no sliding.
// Functions, so the reduce-motion setting is read each time a screen opens.
const stackOptions = () => ({
  headerShown: false,
  gestureEnabled: true,
  animation: noSlide() ? 'none' : 'slide_from_right',
  contentStyle: { backgroundColor: C['surface-container-lowest'] },
  freezeOnBlur: true,
});

// The platform charges and the Offline manager come up from the bottom.
const modalOptions = () => ({ animation: noSlide() ? 'none' : 'slide_from_bottom', gestureDirection: 'vertical' });
// The first screens after the opening logo fade in over its white.
const fadeIn = () => ({ animation: noSlide() ? 'none' : 'fade' });

// Each role has its own bar (TabBar tabsFor): a partner has Home and Me; a
// teacher has Home, Classes, the Assistant, the Library and Me.
function MainTabs() {
  const { user } = useApp();
  const partner = user?.role === 'partner';
  const teacher = user?.role === 'teacher';
  // francophone, with no lessons of their programme yet: the AI tools only
  const fr = isFrancophone(user) && !hasClassUnits(user?.className);
  return (
    <Tabs.Navigator
      key={`${user?.role || 'all'}-${fr ? 'fr' : 'en'}`}
      tabBar={(props) => <TabBar {...props} tabs={tabsFor(user?.role, fr)} />}
      screenOptions={{
        headerShown: false,
        // A short fade between tabs, left out on entry-level phones.
        animation: calmMotion() ? 'none' : 'fade',
        transitionSpec: { animation: 'timing', config: { duration: 150 } },
        sceneStyle: { backgroundColor: C['surface-container-lowest'] },
        freezeOnBlur: true,
      }}
    >
      <Tabs.Screen name="Home" component={Home} />
      {teacher && <Tabs.Screen name="Classes" component={TeacherClasses} />}
      {!partner && !fr && <Tabs.Screen name="Learn" component={Learn} />}
      {!partner && <Tabs.Screen name="Study" component={StudyChat} />}
      {!partner && !fr && <Tabs.Screen name="Lab" component={Lab} />}
      {!partner && !fr && <Tabs.Screen name="Exams" component={Exams} />}
      <Tabs.Screen name="Me" component={Me} />
    </Tabs.Navigator>
  );
}

// The admin console is here too: it follows the admin's own session, not the user's.
const ADMIN = ['Admin', 'AdminPerson', 'AdminPrices', 'AdminStudio', 'AdminMessages', 'AdminReports', 'AdminAnnounce', 'AdminTeam', 'AdminCommunity', 'AdminKeys', 'AdminNight', 'AdminLessons', 'AdminProblems', 'AdminAccount', 'AdminNotices', 'AdminPartners', 'AdminPartner', 'AdminSecurity', 'AdminSchoolsPage', 'PastEdit', 'PastEditor', ...ADMIN_TABS.map((t) => t.name)];
const PUBLIC = ['Splash', 'Welcome', 'Language', 'Register', 'Login', 'Otp', 'Forgot', 'Reset', 'Legal', ...ADMIN];
// What a student whose free month has ended (and who has not paid) can still
// open: signing in and out, setting up the account, the platform charges and
// settings. Anything else leads to the platform charges.
const OPEN_WHEN_LOCKED = [...PUBLIC, 'Role', 'FollowChild', 'SchoolSystem', 'SchoolKind', 'ClassPick', 'ExamYear', 'Series', 'Subjects', 'School', 'Grade', 'StudyTime', 'Reminder', 'SetupDone', 'Paywall', 'Pay', 'Voucher', 'Settings', 'AiProfile', 'Offline', 'Invite', 'PartnerKind', 'PastPapers', 'PastPaper', 'PastQuestion', 'PastSit', 'PastRead'];

// Parents and teachers whose time has ended keep their own tools: a parent's
// children, reports and payments for them, a teacher's classes. The lessons,
// practicals, papers and tutor (Learn, Lab, Exams) lead to the platform charges.
const OPEN_FOR_PARENTS_TEACHERS = [...OPEN_WHEN_LOCKED, 'Main', 'Home', 'Me', 'Notifications', 'ParentReport', 'LinkChild', 'FollowChild', 'ChildDetail', 'Timetable', 'StudySession', 'CreateClass', 'Legal'];
const PAYING_ROLES = ['student', 'parent', 'teacher'];

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C['surface-container-lowest'], primary: C['primary-container'] } };

export default function AppNavigator() {
  const { auth, pro } = useApp();
  const role = auth.user?.role;
  const locked = auth.status === 'authed' && PAYING_ROLES.includes(role) && !pro;
  const enforce = useCallback(() => {
    if (!locked || !navRef.isReady()) return;
    const route = navRef.getCurrentRoute();
    if (!route) return;
    // Students keep the lessons, diagrams, 3D models and papers: what needs full
    // access opens the upgrade popup instead (ui/Upgrade, lib/access).
    if (role === 'student') {
      return;
    } else if (!OPEN_FOR_PARENTS_TEACHERS.includes(route.name)) {
      // Back from the charges leads Home, not to the locked lessons again.
      navRef.reset({ index: 1, routes: [{ name: 'Main', params: { screen: 'Home' } }, { name: 'Paywall', params: { locked: true } }] });
    }
  }, [locked, role]);
  useEffect(enforce, [enforce]);

  // A tapped reminder (lib/reminders) opens its tab once the app is ready.
  useEffect(
    () =>
      onReminderTap((to) => {
        const go = (tries = 0) => {
          if (navRef.isReady() && navRef.getCurrentRoute()?.name !== 'Splash' && auth.status === 'authed') {
            try {
              // a reminder about access opens the payment (or voucher) screen; the others a tab
              if (['Paywall', 'Voucher', 'Notifications'].includes(to)) navRef.navigate(to);
              else navRef.navigate('Main', { screen: to });
            } catch {
              // that tab is not in this account's app
            }
          } else if (tries < 20) setTimeout(() => go(tries + 1), 500);
        };
        go();
      }),
    [auth.status]
  );

  // If the session ends: after signing out, back to the welcome page; if it
  // was revoked or expired, straight to sign in.
  useEffect(() => {
    if (auth.status !== 'guest' || !navRef.isReady()) return;
    const route = navRef.getCurrentRoute();
    if (route && !PUBLIC.includes(route.name)) navRef.reset({ index: 0, routes: [{ name: auth.reason === 'logout' ? 'Welcome' : 'Login' }] });
  }, [auth.status, auth.reason]);

  return (
    <NavigationContainer ref={navRef} theme={theme} onReady={enforce} onStateChange={enforce}>
      <Stack.Navigator initialRouteName="Splash" screenOptions={stackOptions}>
        <Stack.Screen name="Splash" component={Splash} options={{ gestureEnabled: false }} />
        <Stack.Screen name="Welcome" component={Welcome} options={fadeIn} />
        <Stack.Screen name="Language" component={Language} />
        <Stack.Screen name="Register" component={Register} />
        <Stack.Screen name="Login" component={Login} options={fadeIn} />
        <Stack.Screen name="Otp" component={Otp} />
        <Stack.Screen name="Forgot" component={Forgot} />
        <Stack.Screen name="Reset" component={Reset} />
        <Stack.Screen name="Role" component={Role} options={{ gestureEnabled: false }} />
        <Stack.Screen name="SchoolSystem" component={SchoolSystem} />
        <Stack.Screen name="SchoolKind" component={SchoolKind} />
        <Stack.Screen name="ClassPick" component={ClassPick} />
        <Stack.Screen name="ExamYear" component={ExamYear} />
        <Stack.Screen name="Series" component={Series} />
        <Stack.Screen name="Subjects" component={Subjects} />
        <Stack.Screen name="School" component={School} />
        <Stack.Screen name="Grade" component={Grade} />
        <Stack.Screen name="StudyTime" component={StudyTime} />
        <Stack.Screen name="Reminder" component={Reminder} />
        <Stack.Screen name="SetupDone" component={SetupDone} options={{ gestureEnabled: false }} />
        <Stack.Screen name="LinkChild" component={LinkChild} />
        <Stack.Screen name="FollowChild" component={FollowChild} />
        <Stack.Screen name="CreateClass" component={CreateClass} />

        <Stack.Screen name="Main" component={MainTabs} options={() => ({ ...fadeIn(), gestureEnabled: false })} />
        <Stack.Screen name="Topics" component={Topics} />
        <Stack.Screen name="Models" component={Models} />
        <Stack.Screen name="LabList" component={LabList} />
        <Stack.Screen name="ExamMenu" component={ExamMenu} />
        <Stack.Screen name="Unit" component={Unit} />
        <Stack.Screen name="Lesson" component={Lesson} />
        <Stack.Screen name="Specimen" component={Specimen} options={{ gestureEnabled: false }} />
        <Stack.Screen name="LabRun" component={LabRun} options={{ gestureEnabled: false }} />
        <Stack.Screen name="Workbook" component={Workbook} />
        <Stack.Screen name="Quiz" component={Quiz} />
        <Stack.Screen name="ClassTest" component={ClassTest} />
        <Stack.Screen name="ChildDetail" component={ChildDetail} />
        <Stack.Screen name="Timetable" component={Timetable} />
        <Stack.Screen name="StudySession" component={StudySession} />
        <Stack.Screen name="TestResults" component={TestResults} />
        <Stack.Screen name="Paper1" component={Paper1} options={{ gestureEnabled: false }} />
        <Stack.Screen name="Paper2" component={Paper2} options={{ gestureEnabled: false }} />
        <Stack.Screen name="PastPapers" component={PastPapers} />
        <Stack.Screen name="PastPaper" component={PastPaper} />
        <Stack.Screen name="PastQuestion" component={PastQuestion} />
        <Stack.Screen name="PastSit" component={PastSit} options={{ gestureEnabled: false }} />
        <Stack.Screen name="PastRead" component={PastRead} />
        <Stack.Screen name="PastClass" component={PastClass} />
        <Stack.Screen name="PastEdit" component={PastEdit} />
        <Stack.Screen name="PastEditor" component={PastEditor} />
        <Stack.Screen name="TestPapers" component={TestPapers} />
        <Stack.Screen name="TestPaper" component={TestPaper} />
        <Stack.Screen name="Results" component={Results} />
        <Stack.Screen name="Tutor" component={Tutor} />
        <Stack.Screen name="Workspace" component={Workspace} />
        <Stack.Screen name="MarkAnswer" component={MarkAnswer} />
        <Stack.Screen name="MarkAny" component={MarkAny} />
        <Stack.Screen name="ParentReport" component={ParentReport} />
        <Stack.Screen name="Notifications" component={Notifications} />
        <Stack.Screen name="Search" component={Search} />
        <Stack.Screen name="Settings" component={Settings} />
        <Stack.Screen name="AiProfile" component={AiProfile} />
        <Stack.Screen name="JoinClass" component={JoinClass} />
        <Stack.Screen name="Legal" component={Legal} />
        <Stack.Screen name="Paywall" component={Paywall} options={modalOptions} />
        <Stack.Screen name="Pay" component={Pay} />
        <Stack.Screen name="Voucher" component={Voucher} />
        <Stack.Screen name="Admin" component={AdminTabs} options={() => ({ ...fadeIn(), gestureEnabled: false })} />
        <Stack.Screen name="AdminPerson" component={AdminPerson} />
        <Stack.Screen name="AdminPrices" component={AdminPrices} />
        <Stack.Screen name="AdminStudio" component={AdminStudio} />
        <Stack.Screen name="AdminMessages" component={AdminMessages} />
        <Stack.Screen name="AdminReports" component={AdminReports} />
        <Stack.Screen name="AdminAnnounce" component={AdminAnnounce} />
        <Stack.Screen name="AdminCommunity" component={AdminCommunity} />
        <Stack.Screen name="AdminKeys" component={AdminKeys} />
        <Stack.Screen name="AdminNight" component={AdminNight} />
        <Stack.Screen name="AdminLessons" component={AdminLessons} />
        <Stack.Screen name="StudyChat" component={StudyChat} />
        <Stack.Screen name="AdminTeam" component={AdminTeam} />
        <Stack.Screen name="AdminProblems" component={AdminProblems} />
        <Stack.Screen name="AdminAccount" component={AdminAccount} />
        <Stack.Screen name="AdminNotices" component={AdminNotices} />
        <Stack.Screen name="AdminPartners" component={AdminPartners} />
        <Stack.Screen name="AdminPartner" component={AdminPartner} />
        <Stack.Screen name="AdminSecurity" component={AdminSecurity} />
        <Stack.Screen name="AdminSchoolsPage" component={AdminSchools} />
        <Stack.Screen name="Invite" component={Invite} />
        <Stack.Screen name="PartnerKind" component={PartnerKind} />
        <Stack.Screen name="Offline" component={Offline} options={modalOptions} />
      </Stack.Navigator>
      <AccessReminder navRef={navRef} />
      <Upgrade navRef={navRef} />
    </NavigationContainer>
  );
}
