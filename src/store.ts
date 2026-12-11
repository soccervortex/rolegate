import fs from "fs";
import path from "path";

export interface Plan {
  id: string;
  name: string;
  priceCents: number;
  discordRoleId: string;
  stripePriceId?: string; // TODO(Stripe): wordt pas gevuld als Stripe is gekoppeld
  guildId?: string;
}

export interface Member {
  discordId: string;
  customerId: string;
  planId: string;
  subscriptionId?: string;
}

export interface Choice {
  discordId: string;
  guildId: string;
  planId: string;
  at: number;
}

interface Data {
  plans: Plan[];
  members: Member[];
  choices?: Choice[];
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
  plansForGuild(guildId: string) {
    return this.data.plans.filter((p) => !p.guildId || p.guildId === guildId);
  }
  setChoice(c: Choice) {
    const list = (this.data.choices ??= []).filter((x) => !(x.discordId === c.discordId && x.guildId === c.guildId));
    list.push(c);
    this.data.choices = list;
    this.save();
  }
  getChoice(discordId: string, guildId: string) {
    return (this.data.choices ?? []).find((x) => x.discordId === discordId && x.guildId === guildId);
  }
  membersOf(discordId: string) {
    return this.data.members.filter((m) => m.discordId === discordId);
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
