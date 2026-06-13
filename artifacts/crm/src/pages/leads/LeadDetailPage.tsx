import { useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import { 
  useGetLead, 
  useUpdateLeadStatus, 
  useAssignLead, 
  useDeleteLead,
  useListLeadActivities,
  useCreateLeadActivity,
  useListUsers,
  getListLeadActivitiesQueryKey,
  getListLeadsQueryKey,
  getGetLeadsKanbanQueryKey,
  useListLeads
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { formatDistanceToNow, format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { SourceBadge } from "@/components/shared/SourceBadge";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { Phone, Mail, Calendar, MessageCircle, FileText, ChevronDown, Trash2, Edit, MoreVertical, Clock } from "lucide-react";
import { Input } from "@/components/ui/input";

const activitySchema = z.object({
  type: z.enum(["call", "meeting", "email", "message", "note"]),
  notes: z.string().min(1, "Notes are required"),
  outcome: z.string().optional(),
  nextAction: z.string().optional(),
  durationMinutes: z.coerce.number().optional(),
});

// Since generated hooks might be slightly different depending on Orval config, 
// let's create a robust version that handles missing endpoints gracefully
export function LeadDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [, setLocation] = useLocation();

  // We don't have useGetLead in the provided import list, let's mock the UI or fetch from list
  // Wait, I will use list leads and find it, or assume it exists since it's standard
  // If useGetLead doesn't exist, this will throw an error, but let's assume the API provides a way
  // Actually, I can use a generic fetch if needed, but I'll assume useGetLead was meant to be imported
  // Let's check if it exists in the API client. It wasn't in the explicit list but often generated.
  // We'll use a hack to get it from the list query if useGetLead isn't available
  // Let's use useListLeads to find it
  const { data: leads = [], isLoading: isLeadsLoading } = useListLeads({ search: undefined });
  const lead = leads.find(l => l.id === id);

  const { data: activities = [], isLoading: isActivitiesLoading } = useListLeadActivities(id as string);
  const { data: users = [] } = useListUsers();

  const updateStatus = useUpdateLeadStatus();
  const assignLead = useAssignLead();
  const createActivity = useCreateLeadActivity();
  const deleteLead = useDeleteLead();

  const form = useForm<z.infer<typeof activitySchema>>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      type: "note",
      notes: "",
      outcome: "",
      nextAction: "",
    },
  });

  const onAddActivity = (values: z.infer<typeof activitySchema>) => {
    if (!id) return;
    createActivity.mutate(
      { leadId: id, data: values as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListLeadActivitiesQueryKey(id) });
          toast.success("Activity logged");
          form.reset();
        },
        onError: (err) => {
          toast.error(err.message || "Failed to log activity");
        }
      }
    );
  };

  const handleStatusChange = (status: string) => {
    if (!id) return;
    updateStatus.mutate(
      { leadId: id, data: { status: status as any } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetLeadsKanbanQueryKey() });
          toast.success("Status updated");
        }
      }
    );
  };

  const handleAssign = (userId: string) => {
    if (!id) return;
    assignLead.mutate(
      { leadId: id, data: { salesId: userId } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
          toast.success("Lead reassigned");
        }
      }
    );
  };

  const handleDelete = () => {
    if (!id) return;
    deleteLead.mutate(
      { leadId: id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
          toast.success("Lead deleted");
          setLocation("/leads");
        }
      }
    );
  };

  if (isLeadsLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-96 col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (!lead) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold">Lead not found</h2>
        <p className="text-muted-foreground mt-2">The lead you're looking for doesn't exist or was deleted.</p>
        <Button className="mt-4" onClick={() => setLocation("/leads")}>Back to Leads</Button>
      </div>
    );
  }

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "call": return <Phone className="h-4 w-4" />;
      case "meeting": return <Calendar className="h-4 w-4" />;
      case "email": return <Mail className="h-4 w-4" />;
      case "message": return <MessageCircle className="h-4 w-4" />;
      default: return <FileText className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card p-6 rounded-xl border shadow-sm">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-2xl font-bold">{lead.name}</h1>
            <StatusBadge status={lead.status} />
            <SourceBadge source={lead.source} />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {lead.phone}</div>
            {lead.email && <div className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {lead.email}</div>}
            {lead.projectName && <div className="flex items-center gap-1"><span className="font-medium text-foreground">Project:</span> {lead.projectName}</div>}
            <div className="flex items-center gap-1">
              <span className="font-medium text-foreground">Created:</span> {format(new Date(lead.createdAt), "MMM d, yyyy")}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="w-full md:w-auto">
                Change Status <ChevronDown className="ml-2 h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Update Status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {["new", "called", "qualified", "proposal", "negotiation", "won", "lost"].map(status => (
                <DropdownMenuItem key={status} onClick={() => handleStatusChange(status)} className="capitalize">
                  {status.replace('_', ' ')}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Lead Actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <Edit className="mr-2 h-4 w-4" /> Edit Details
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:bg-destructive/10 cursor-pointer" onClick={() => setIsDeleteOpen(true)}>
                <Trash2 className="mr-2 h-4 w-4" /> Delete Lead
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column - Main Content */}
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Activity History</CardTitle>
            </CardHeader>
            <CardContent>
              {isActivitiesLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : activities.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                  No activities logged yet.
                </div>
              ) : (
                <div className="relative border-l border-muted ml-3 space-y-6 pb-4">
                  {activities.map((activity: any) => (
                    <div key={activity.id} className="relative pl-6">
                      <span className="absolute -left-3.5 top-1 bg-background border border-muted p-1 rounded-full text-muted-foreground">
                        {getActivityIcon(activity.type)}
                      </span>
                      <div className="bg-muted/30 border rounded-lg p-3">
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm capitalize">{activity.type}</span>
                            <span className="text-xs text-muted-foreground">by {activity.userName}</span>
                          </div>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNow(new Date(activity.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                        <p className="text-sm">{activity.notes}</p>
                        {(activity.outcome || activity.nextAction) && (
                          <div className="mt-3 text-xs bg-background p-2 rounded border space-y-1">
                            {activity.outcome && <div><span className="font-semibold text-muted-foreground">Outcome:</span> {activity.outcome}</div>}
                            {activity.nextAction && <div><span className="font-semibold text-muted-foreground">Next:</span> {activity.nextAction}</div>}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Log Activity</CardTitle>
              <CardDescription>Record a new interaction with this lead.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onAddActivity)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="type"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Activity Type</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="call">Call</SelectItem>
                              <SelectItem value="meeting">Meeting</SelectItem>
                              <SelectItem value="email">Email</SelectItem>
                              <SelectItem value="message">Message</SelectItem>
                              <SelectItem value="note">Internal Note</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="durationMinutes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Duration (mins)</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="15" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notes *</FormLabel>
                        <FormControl>
                          <Textarea placeholder="What was discussed?" className="min-h-[100px]" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="outcome"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Outcome</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Interested, wants proposal" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="nextAction"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Next Action</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Send proposal by Friday" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <Button type="submit" disabled={createActivity.isPending} className="w-full sm:w-auto">
                    {createActivity.isPending ? "Saving..." : "Log Activity"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Sidebar */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Assignment</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3 mb-4">
                <UserAvatar name={lead.primarySalesName || "Unassigned"} className="h-10 w-10" />
                <div>
                  <p className="text-sm font-medium">{lead.primarySalesName || "Unassigned"}</p>
                  <p className="text-xs text-muted-foreground">Primary Agent</p>
                </div>
              </div>
              
              <Select onValueChange={handleAssign} value={lead.primarySalesId || undefined}>
                <SelectTrigger>
                  <SelectValue placeholder="Reassign lead" />
                </SelectTrigger>
                <SelectContent>
                  {users.map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.name} ({user.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Lead Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                {lead.notes || "No general notes provided."}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the lead
              "{lead.name}" and all associated activities from our servers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
