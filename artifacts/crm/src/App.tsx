import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "next-themes";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import NotFound from "@/pages/not-found";

// Pages
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { DashboardPage } from "@/pages/dashboard/DashboardPage";
import { LeadsListPage } from "@/pages/leads/LeadsListPage";
import { LeadsKanbanPage } from "@/pages/leads/LeadsKanbanPage";
import { LeadDetailPage } from "@/pages/leads/LeadDetailPage";
import { ProjectsPage } from "@/pages/projects/ProjectsPage";
import { ProjectDetailPage } from "@/pages/projects/ProjectDetailPage";
import { ResalePage } from "@/pages/resale/ResalePage";
import { ClientsPage } from "@/pages/clients/ClientsPage";
import { EmployeesPage } from "@/pages/employees/EmployeesPage";
import { PendingEmployeesPage } from "@/pages/employees/PendingEmployeesPage";
import { PlannerPage } from "@/pages/planner/PlannerPage";
import { ReportsPage } from "@/pages/reports/ReportsPage";
import { ProfilePage } from "@/pages/profile/ProfilePage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, ...rest }: { component: any; path: string }) {
  const { currentUser, isLoading } = useAuth();
  
  return (
    <Route
      {...rest}
      component={() => {
        if (isLoading) return null;
        if (!currentUser) return <Redirect to="/login" />;
        return (
          <AppLayout>
            <Component />
          </AppLayout>
        );
      }}
    />
  );
}

function Router() {
  const { currentUser, isLoading } = useAuth();

  return (
    <Switch>
      <Route path="/">
        {() => {
          if (isLoading) return null;
          if (currentUser) return <Redirect to="/dashboard" />;
          return <Redirect to="/login" />;
        }}
      </Route>
      
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />

      <ProtectedRoute path="/dashboard" component={DashboardPage} />
      <ProtectedRoute path="/leads" component={LeadsListPage} />
      <ProtectedRoute path="/leads/kanban" component={LeadsKanbanPage} />
      <ProtectedRoute path="/leads/:id" component={LeadDetailPage} />
      <ProtectedRoute path="/projects" component={ProjectsPage} />
      <ProtectedRoute path="/projects/:id" component={ProjectDetailPage} />
      <ProtectedRoute path="/resale" component={ResalePage} />
      <ProtectedRoute path="/clients" component={ClientsPage} />
      <ProtectedRoute path="/employees" component={EmployeesPage} />
      <ProtectedRoute path="/employees/pending" component={PendingEmployeesPage} />
      <ProtectedRoute path="/planner" component={PlannerPage} />
      <ProtectedRoute path="/reports" component={ReportsPage} />
      <ProtectedRoute path="/profile" component={ProfilePage} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AuthProvider>
              <Router />
            </AuthProvider>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
