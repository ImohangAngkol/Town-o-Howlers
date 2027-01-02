import Countdown from "../match/Countdown.jsx";
import PrivateCard from "../match/PrivateCard.jsx";

export default function RoleTest({ role, endsAt }) {
  return (
    <section className="role-test" aria-labelledby="role-test-title">
      <div className="role-test__top">
        <h2 id="role-test-title" className="lobby__heading">
          Role test
        </h2>
        <Countdown endsAt={endsAt} />
      </div>
      <PrivateCard role={role} />
    </section>
  );
}
