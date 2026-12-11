import fs from "fs";
import path from "path";

export interface Plan {
  id: string;
  name: string;
  priceCents: number;
  discordRoleId: string;
  stripePriceId: string;
  guildId?: string;
}

export interface Member {
  discordId: string;
  customerId: string;
  planId: string;
  subscriptionId?: string;
}

interface Data {
  plans: Plan[];
  members: Member[];
}

export class Store {
  private data: Data = { plans: [], members: [] };

  constructor(private file?: string) {
    if (file && fs.existsSync(file)) {
      this.data = JSON.parse(fs.readFileSync(file, "utf8"));
    }
  }

  private save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
  }

  addPlan(p: Plan) {
    this.data.plans.push(p);
    this.save();
  }
  plans() {
    return this.data.plans;
  }
  getPlan(id: string) {
    return this.data.plans.find((p) => p.id === id);
  }
  upsertMember(m: Member) {
    const i = this.data.members.findIndex((x) => x.discordId === m.discordId && x.planId === m.planId);
    if (i >= 0) this.data.members[i] = m;
    else this.data.members.push(m);
    this.save();
  }
  byCustomer(customerId: string) {
    return this.data.members.filter((m) => m.customerId === customerId);
  }
  removeMember(m: Member) {
    this.data.members = this.data.members.filter((x) => x !== m);
    this.save();
  }
}
