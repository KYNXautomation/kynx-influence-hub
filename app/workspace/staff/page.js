"use client";

import { useEffect, useState } from "react";
import { Workspace } from "../../../components/Workspace";
import { useRole } from "../../../components/RoleProvider";
import { roleById, specialists, staffRoles } from "../../../lib/roles";
import { talentManagers } from "../../../lib/talents";
import { supabase } from "../../../lib/supabase";

// Names offered for each role's person field; a new name can be typed too.
const names = { specialists, talents: talentManagers };

function NameInput({ role, ...props }) {
  if (!names[role]) return <input {...props} disabled placeholder="—" />;
  return (
    <>
      <input {...props} list={`names-${role}`} placeholder="Name" />
      <datalist id={`names-${role}`}>{names[role].map((name) => <option key={name} value={name} />)}</datalist>
    </>
  );
}

function StaffList({ me }) {
  const [rows, setRows] = useState(null);
  const [notice, setNotice] = useState("");
  const [role, setRole] = useState("specialists");

  const load = () =>
    supabase
      .from("staff")
      .select("email, role, person")
      .order("role")
      .order("email")
      .then(({ data, error }) => (error ? setNotice(`Could not load the staff list: ${error.message}`) : setRows(data)));
  useEffect(() => {
    load();
  }, []);

  async function run(query, done) {
    const { error } = await query;
    setNotice(error ? `Not saved: ${error.message}` : done);
    load();
    return !error;
  }

  function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") || "").trim().toLowerCase();
    if (!email) return;
    const person = names[role] ? String(data.get("person") || "").trim() || null : null;
    run(supabase.from("staff").insert({ email, role, person }), `${email} can now sign in as ${roleById(role).label}.`).then((ok) => ok && form.reset());
  }

  const update = (email, change) => run(supabase.from("staff").update(change).eq("email", email), `${email} updated.`);
  const remove = (email) => window.confirm(`Remove ${email} from the staff list?`) && run(supabase.from("staff").delete().eq("email", email), `${email} removed.`);

  if (!rows) return notice ? <p className="notice">{notice}</p> : <p className="empty">Loading staff…</p>;

  return (
    <>
      {notice ? <p className="notice" role="status">{notice}</p> : null}
      <form className="filters" onSubmit={add}>
        <label>
          Google email
          <input name="email" type="email" placeholder="name@gmail.com" required />
        </label>
        <label>
          Role
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            {staffRoles.map((id) => <option key={id} value={id}>{roleById(id).label}</option>)}
          </select>
        </label>
        <label>
          Name
          <NameInput role={role} name="person" />
        </label>
        <button className="apply" type="submit">Add person</button>
      </form>
      <p className="result-line">{rows.length} people on the staff list</p>
      <div className="staff-scroll"><table className="staff-table">
        <thead>
          <tr><th>Email</th><th>Role</th><th>Name</th><th></th></tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const self = row.email === me;
            return (
              <tr key={`${row.email}-${row.person}`}>
                <td>{row.email}{self ? " (you)" : ""}</td>
                <td>
                  <select aria-label={`Role for ${row.email}`} value={row.role} disabled={self} onChange={(event) => update(row.email, { role: event.target.value, person: names[event.target.value] ? row.person : null })}>
                    {staffRoles.map((id) => <option key={id} value={id}>{roleById(id).label}</option>)}
                  </select>
                </td>
                <td>
                  <NameInput
                    role={row.role}
                    aria-label={`Name for ${row.email}`}
                    defaultValue={row.person || ""}
                    onBlur={(event) => event.target.value.trim() !== (row.person || "") && update(row.email, { person: event.target.value.trim() || null })}
                  />
                </td>
                <td>
                  <button type="button" disabled={self} title={self ? "You cannot remove your own account." : undefined} onClick={() => remove(row.email)}>Remove</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </>
  );
}

export default function StaffPage() {
  const { account, user } = useRole();
  return (
    <Workspace active="/workspace/staff">
      <header className="page-head">
        <p className="eyebrow">Admin</p>
        <h1>Staff</h1>
        <p className="lede">Who can sign in to the KYNX workspace, and as what. Changes apply the next time that person opens a page.</p>
      </header>
      {account?.role === "admin" ? <StaffList me={(user?.email || "").toLowerCase()} /> : <p className="empty">Only admins can manage staff.</p>}
    </Workspace>
  );
}
