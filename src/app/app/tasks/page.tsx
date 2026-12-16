import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { Task } from "@/lib/server/models";
import { TaskCheck } from "@/components/record-forms";
import { Empty, PageHead } from "@/components/ui";

export default async function TasksPage() {
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const tasks = await Task.find({ workspaceId: user.workspaceId }).sort({ done: 1, dueAt: 1 }).lean();
  const canWrite = can(user.role, "queue.write");

  return (
    <div>
      <PageHead title="Tasks" text="Follow-ups created by workflows. Due dates are in the workspace timezone." />
      {tasks.length === 0 ? <Empty title="No tasks" text="The lead intake workflow creates a follow-up due the next day." /> : (
        <table className="data">
          <thead><tr><th></th><th>Task</th><th>Due</th></tr></thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={String(task._id)}>
                <td>{canWrite ? <TaskCheck id={String(task._id)} done={task.done} /> : task.done ? "Done" : "Open"}</td>
                <td style={{ textDecoration: task.done ? "line-through" : "none" }}>{task.title}</td>
                <td className="nums small">{formatWhen(task.dueAt, workspace.timezone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
