import { Link, useLocation } from "react-router";
import { Compass, ArrowLeft } from "lucide-react";
import { NavoraMark } from "@/app/app-icons";
import { paths } from "@/app/routes";

export const NotFoundPage = () => {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-16"
      style={{ background: "linear-gradient(145deg,#12244A 0%,#0E3D26 100%)" }}>
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center mb-6">
          <NavoraMark size={52}/>
        </div>

        <p className="text-[5rem] leading-none font-black text-white/15"
          style={{ fontFamily: "'Poppins',sans-serif" }}>404</p>

        <h1 className="text-2xl font-black text-white mt-2"
          style={{ fontFamily: "'Poppins',sans-serif" }}>
          This route doesn't exist
        </h1>

        <p className="text-white/55 text-sm mt-3 leading-relaxed">
          We couldn't find anything at{" "}
          <span className="font-mono text-[#27C96F] break-all">{pathname}</span>.
          It may have moved, or the link might be mistyped.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link to={paths.home}
            className="h-11 px-6 rounded-xl bg-accent text-white text-sm font-black flex items-center justify-center gap-2 hover:bg-[#27C96F] transition-colors">
            <Compass className="w-4 h-4"/>Go to Home
          </Link>
          <button onClick={() => window.history.back()}
            className="h-11 px-6 rounded-xl border border-white/20 text-white/80 text-sm font-bold flex items-center justify-center gap-2 hover:bg-white/10 transition-colors">
            <ArrowLeft className="w-4 h-4"/>Back
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
