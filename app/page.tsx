import { AtmConsole } from "@/components/AtmConsole";
import { CityConsole } from "@/components/CityConsole";
import { Experience } from "@/components/Experience";
import { Proof } from "@/components/Proof";
import { Story } from "@/components/Story";
import { NetworkProvider } from "@/components/useNetwork";

const TEAM = ["Vijay Patil", "Srujan Mattur", "Sushanth S", "Sagar Ganiger", "Sujay R Dhang"];

export default function Page() {
  return (
    <Experience>
      <a className="skip" href="#withdraw">Skip to the ATM</a>
      <header className="bar">
        <a href="#top" className="brand">Smart ATM</a>
        <nav aria-label="Main"><a href="#withdraw">Withdraw</a><a href="#network">Cash van</a><a href="#proof">Proof</a></nav>
      </header>
      <main id="top">
        <Story />
        <NetworkProvider><AtmConsole /><CityConsole /></NetworkProvider>
        <Proof />
      </main>
      <footer>
        <div className="wrap">
          <h2>Made by five students in Hubballi</h2>
          <ul>{TEAM.map((name) => <li key={name}>{name}</li>)}</ul>
          <p>Design and Analysis of Algorithms, KLE Technological University. The dispenser and van routing are written in C++, compiled to WebAssembly and run on the server. ATM names, cash and roads are sample data. Built with help from Claude.</p>
        </div>
      </footer>
    </Experience>
  );
}
