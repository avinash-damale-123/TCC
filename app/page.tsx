import {redirect} from "next/navigation";
import {currentUser} from "@/lib/auth";
import Console from "@/components/Console";
export const dynamic="force-dynamic";
export default async function Home(){const user=await currentUser();if(!user)redirect("/login");return <Console user={{id:user.id,email:user.email,name:user.name,role:user.role}}/>}
