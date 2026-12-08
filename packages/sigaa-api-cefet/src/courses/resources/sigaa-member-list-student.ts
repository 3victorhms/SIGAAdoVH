/**
 * @category Public
 */
export interface Member {
  name: string;
  /** Not shown by every institution (e.g. CEFET-MG) */
  username?: string;
  /** Not shown by every institution (e.g. CEFET-MG students) */
  email?: string;
  photoURL?: URL;
}

/**
 * @category Public
 */
export interface Teacher extends Member {
  formation?: string;
  department?: string;
}

/**
 * @category Public
 */
export interface Student extends Member {
  registration?: string;
  program?: string;
  /** Not shown by every institution (e.g. CEFET-MG) */
  registrationDate?: Date;
}

/**
 * @category Public
 */
export interface MemberList {
  students: Student[];
  teachers: Teacher[];
}
