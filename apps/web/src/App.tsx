import { Navigate, Route, Routes } from 'react-router';
import { RequireAuth } from '@/auth/RequireAuth';
import { AppShell } from '@/components/AppShell';
import { GatehouseHost } from '@/components/GatehouseHost';
import { GATEHOUSE_PATH } from '@/lib/gatehouse';
import { ActivityPage } from '@/routes/admin/ActivityPage';
import { TokensPage } from '@/routes/admin/TokensPage';
import { CommonplacePage } from '@/routes/commonplace/CommonplacePage';
import { QuoteEditor } from '@/routes/commonplace/QuoteEditor';
import { VerseEditor } from '@/routes/commonplace/VerseEditor';
import { GroupFrame, GroupGate } from '@/group/GroupGate';
import { CalendarPage } from '@/routes/group/CalendarPage';
import { ClaimPage } from '@/routes/group/ClaimPage';
import { GatehousePage } from '@/routes/gatehouse/GatehousePage';
import { EventEdit, GuideEdit, LiturgyEdit, MemberEdit, SignupEdit } from '@/routes/group/edit';
import { GroupHome } from '@/routes/group/GroupHome';
import { GroupLanding } from '@/routes/group/GroupLanding';
import { GuidePage } from '@/routes/group/GuidePage';
import { MembersPage } from '@/routes/group/MembersPage';
import { SignupsPage } from '@/routes/group/SignupsPage';
import { Home } from '@/routes/home/Home';
import { GroceriesPage } from '@/routes/meals/GroceriesPage';
import { MealPlanEditor } from '@/routes/meals/MealPlanEditor';
import { MealsPage } from '@/routes/meals/MealsPage';
import { NotYet } from '@/routes/NotYet';
import { RecipeDetail } from '@/routes/recipes/RecipeDetail';
import { RecipeDiff } from '@/routes/recipes/RecipeDiff';
import { RecipeEditor } from '@/routes/recipes/RecipeEditor';
import { RecipeHistory } from '@/routes/recipes/RecipeHistory';
import { RecipeList } from '@/routes/recipes/RecipeList';
import { SignIn } from '@/routes/SignIn';
import { StackPage } from '@/routes/stack/StackPage';

/**
 * Route table. Screens are added under the shell as phases bring them. The group slice sits
 * behind its own gate (docs/phases/04-group.md): a signed-in admin sees it inside the shell,
 * a co-lead and every device in the group's own chrome, and the link landing needs nothing.
 * The gatehouse sits above all of it: the overlay that opens over a slow load, and its own
 * page, which needs no session (docs/DESIGN-VALUES.md "The gatehouse").
 */
export function App() {
  return (
    <>
      <GatehouseHost />
      <AppRoutes />
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignIn />} />
      <Route path={GATEHOUSE_PATH} element={<GatehousePage />} />
      <Route path="/group/sign-in" element={<SignIn client="group" />} />
      <Route path="/g/:token" element={<GroupLanding />} />
      <Route element={<GroupGate />}>
        <Route element={<GroupFrame />}>
          <Route path="/group" element={<GroupHome />} />
          <Route path="/group/guide" element={<GuidePage />} />
          <Route path="/group/guide/new" element={<GuideEdit />} />
          <Route path="/group/guide/:id" element={<GuidePage />} />
          <Route path="/group/guide/:id/edit" element={<GuideEdit />} />
          <Route path="/group/liturgy/edit" element={<LiturgyEdit />} />
          <Route path="/group/signups" element={<SignupsPage />} />
          <Route path="/group/signups/new" element={<SignupEdit />} />
          <Route path="/group/signups/:id" element={<SignupsPage />} />
          <Route path="/group/signups/:id/edit" element={<SignupEdit />} />
          <Route path="/group/calendar" element={<CalendarPage />} />
          <Route path="/group/calendar/new" element={<EventEdit />} />
          <Route path="/group/calendar/:id/edit" element={<EventEdit />} />
          <Route path="/group/members" element={<MembersPage />} />
          <Route path="/group/members/new" element={<MemberEdit />} />
          <Route path="/group/members/:id/edit" element={<MemberEdit />} />
          <Route path="/group/claim" element={<ClaimPage />} />
        </Route>
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<Home />} />
          <Route path="/commonplace" element={<CommonplacePage />} />
          <Route path="/commonplace/verses/new" element={<VerseEditor />} />
          <Route path="/commonplace/verses/:id/edit" element={<VerseEditor />} />
          <Route path="/commonplace/quotes/new" element={<QuoteEditor />} />
          <Route path="/commonplace/quotes/:id/edit" element={<QuoteEditor />} />
          <Route path="/recipes" element={<RecipeList />} />
          <Route path="/recipes/new" element={<RecipeEditor />} />
          <Route path="/recipes/:id" element={<RecipeDetail />} />
          <Route path="/recipes/:id/edit" element={<RecipeEditor />} />
          <Route path="/recipes/:id/history" element={<RecipeHistory />} />
          <Route path="/recipes/:id/diff" element={<RecipeDiff />} />
          <Route path="/meals" element={<MealsPage />} />
          <Route path="/meals/new" element={<MealPlanEditor />} />
          <Route path="/meals/:id" element={<MealsPage />} />
          <Route path="/meals/:id/edit" element={<MealPlanEditor />} />
          <Route path="/meals/:id/groceries" element={<GroceriesPage />} />
          <Route path="/writing" element={<NotYet place="Writing" phase="Phase 6" />} />
          <Route path="/stack" element={<StackPage />} />
          <Route path="/admin/tokens" element={<TokensPage />} />
          <Route path="/admin/activity" element={<ActivityPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
